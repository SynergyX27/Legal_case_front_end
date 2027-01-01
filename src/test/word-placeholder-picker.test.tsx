import { fireEvent,render,screen,waitFor,cleanup } from "@testing-library/react";
import { afterEach,describe,expect,it,vi } from "vitest";
import { fallbackCatalog,placeholderChoices,placeholderToken,WordPlaceholderPicker } from "../components/lf/word-placeholder-picker";
import { WordRibbonStudio } from "../components/lf/word-ribbon-studio";
import { api } from "@/lib/api";
vi.mock("@/lib/api",()=>({api:vi.fn().mockResolvedValue({signatures:[]})}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
const catalog={...fallbackCatalog,sources:[...fallbackCatalog.sources,"custom.a","custom.b"],sourceLabels:{"custom.a":"Hearing date","custom.b":"Hearing date"}};
describe("Word template placeholder selection",()=>{
  it("lists standard fields and assigns unique custom codes without changing existing mappings",()=>{
    const choices=placeholderChoices(catalog,{custom_hearing_date:"manual",custom_saved:"custom.a"},["custom_hearing_date_2"]);
    expect(choices.find(c=>c.code==="znme")).toMatchObject({source:"residentName"});
    expect(choices.find(c=>c.code==="custom_saved")).toMatchObject({source:"custom.a"});
    expect(choices.find(c=>c.source==="custom.b")?.code).toBe("custom_hearing_date_3");
    expect(new Set(choices.map(c=>c.code)).size).toBe(choices.length);
    expect(placeholderToken("tscne")).toBe("(@tscne)");
  });
  it("uses server field definitions and categories, without showing restricted mappings",()=>{
    const full={fields:{...fallbackCatalog.fields,vis_ri:"visRI",money_owed:"moneyOwed",case_manager:"manager.name"},sources:[...fallbackCatalog.sources,"visRI","moneyOwed","manager.name"],fieldDefinitions:[{code:"vis_ri",source:"visRI",label:"VIS - RI (Visual Repair Item)",group:"Visit details"},{code:"money_owed",source:"moneyOwed",label:"Original case balance (USD)",group:"Financials"},{code:"case_manager",source:"manager.name",label:"Case manager",group:"Data / service"}]};
    const insert=vi.fn();
    render(<WordPlaceholderPicker open onOpenChange={()=>{}} onInsert={insert} onClosed={()=>{}} catalog={full} mappings={{}} usedCodes={[]}/>);
    fireEvent.change(screen.getByLabelText("Filter placeholder category"),{target:{value:"Visit details"}});
    fireEvent.click(screen.getByRole("button",{name:/VIS - RI/}));
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({code:"vis_ri",source:"visRI"}));
    expect(screen.queryByText("Original case balance (USD)")).not.toBeInTheDocument();
    const restricted={...fallbackCatalog,reservedCodes:["money_owed","notes"]};
    expect(placeholderChoices(restricted,{secret:"moneyOwed"},["money_owed","notes"])).not.toEqual(expect.arrayContaining([expect.objectContaining({code:"money_owed"})]));
    expect(placeholderChoices(restricted,{secret:"moneyOwed"}).some(c=>c.code==="secret")).toBe(false);
  });
  it("searches using labels and codes and returns the chosen source",()=>{
    const insert=vi.fn();
    render(<WordPlaceholderPicker open onOpenChange={()=>{}} onInsert={insert} onClosed={()=>{}} catalog={catalog} mappings={{}} usedCodes={[]}/>);
    fireEvent.change(screen.getByLabelText("Search placeholders"),{target:{value:"tscne"}});
    expect(screen.queryByText("Tenant / resident name")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button",{name:/Case number/}));
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({code:"tscne",source:"number"}));
  });
  it("allows new mapped fields but prevents duplicate or invalid codes",()=>{
    const insert=vi.fn();
    render(<WordPlaceholderPicker open onOpenChange={()=>{}} onInsert={insert} onClosed={()=>{}} catalog={catalog} mappings={{}} usedCodes={[]}/>);
    fireEvent.click(screen.getByRole("button",{name:"Create custom placeholder"}));
    fireEvent.change(screen.getByLabelText("Field code"),{target:{value:"znme"}});
    expect(screen.getByRole("button",{name:/Insert \(@znme\)/})).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Field code"),{target:{value:"hearing_time"}});
    fireEvent.change(screen.getByLabelText("Data source"),{target:{value:"custom.a"}});
    fireEvent.click(screen.getByRole("button",{name:/Insert \(@hearing_time\)/}));
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({code:"hearing_time",source:"custom.a"}));
  });
  it("returns to the editor caret and saves the selected custom field mapping",async()=>{
    Object.defineProperty(document,"queryCommandState",{configurable:true,value:()=>false});
    Object.defineProperty(document,"execCommand",{configurable:true,value:vi.fn((_cmd,_ui,value)=>{
      const sel=window.getSelection()!;const range=sel.getRangeAt(0);range.deleteContents();const node=document.createTextNode(value);range.insertNode(node);range.setStartAfter(node);range.collapse(true);sel.removeAllRanges();sel.addRange(range);return true;
    })});
    render(<WordRibbonStudio active onPreparePdf={()=>{}} onAutomationSaved={()=>{}} placeholderCatalog={catalog}/>);
    const body=screen.getByRole("textbox",{name:"Word document body"});
    body.innerHTML="<p>Before after</p>";const range=document.createRange();range.setStart(body.querySelector("p")!.firstChild!,7);range.collapse(true);window.getSelection()!.removeAllRanges();window.getSelection()!.addRange(range);
    fireEvent.click(screen.getByRole("button",{name:"Insert placeholder"}));
    fireEvent.change(screen.getByLabelText("Search placeholders"),{target:{value:"custom_hearing_date"}});
    fireEvent.click(screen.getAllByRole("button",{name:/Hearing date/})[0]);
    await waitFor(()=>expect(body.textContent).toBe("Before (@custom_hearing_date)after"));
    fireEvent.click(screen.getByRole("button",{name:"Save as automation template"}));
    await waitFor(()=>expect(api).toHaveBeenCalledWith("/document-automation/templates",expect.objectContaining({body:expect.objectContaining({mappings:{custom_hearing_date:"custom.a"}})})));
  });
});
