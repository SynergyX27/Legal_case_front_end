import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ExcelWorkspace } from "../components/lf/excel-workspace";
import type { SheetStyles } from "../lib/studio-office-style";

it("edits a cell and passes the latest sheet to PDF and signature actions",()=>{
  const pdf=vi.fn(), signature=vi.fn();
  function Harness() {
    const [rows,setRows]=useState([["Name","Amount"],["Client","10"]]);
    const [styles,setStyles]=useState<SheetStyles>({});
    const [widths,setWidths]=useState<Record<number,number>>({});
    const [cell,setCell]=useState({row:0,col:0});
    return <ExcelWorkspace {...{rows,setRows,styles,setStyles,widths,setWidths,cell,setCell}}
      name="Rates" setName={()=>{}} busy={false} onPdf={pdf} onSignature={signature}
      onDownload={()=>{}} onSave={()=>{}}/>;
  }
  const {container}=render(<Harness/>);
  fireEvent.click(container.querySelector("#excel-cell-1-1")!);
  const formula=screen.getByLabelText("Formula bar");
  fireEvent.focus(formula);
  fireEvent.change(formula,{target:{value:"25"}});
  fireEvent.click(screen.getByRole("button",{name:"Save as PDF"}));
  expect(pdf.mock.calls[0][0][1][1]).toBe("25");
  fireEvent.click(screen.getByRole("button",{name:"Signature field"}));
  expect(signature.mock.calls[0][0][1][1]).toBe("25");
});
