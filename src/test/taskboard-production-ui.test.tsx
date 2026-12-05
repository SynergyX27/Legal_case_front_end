import {afterEach,describe,it,expect,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {TaskBoard} from '../components/taskboard/task-board';
const mocks=vi.hoisted(()=>({api:vi.fn()}));
vi.mock('@/lib/api',()=>({api:mocks.api}));
vi.mock('@/lib/store',()=>({useMe:()=>({id:'manager',role:'manager',name:'Case manager'})}));
vi.mock('sonner',()=>({toast:{success:vi.fn(),error:vi.fn()}}));
afterEach(()=>{cleanup();vi.clearAllMocks()});
function payload(){const d=new Date(),sunday=new Date(d);sunday.setDate(d.getDate()-d.getDay());const local=(v:Date)=>new Date(v.getTime()-v.getTimezoneOffset()*60000).toISOString().slice(0,10);const old=new Date(sunday);old.setDate(old.getDate()-7);const job=(id:string,status:string,date:string,crew:string[])=>({id,caseId:id,title:'Service '+id,date,time:'09:00',minutes:60,status,followCase:true,crew,leadId:crew[0]||'',instructions:'',checklist:[],version:1});return {jobs:[job('one','Scheduled',local(sunday),['worker']),job('two','Completed',local(d),['worker']),job('older','In Progress',local(old),['worker'])],cases:['one','two','older'].map(id=>({id,number:'CASE-'+id,managerId:'manager',tenant:'Tenant '+id,address:'Test street'})),people:[{id:'worker',name:'John James',data:{}}],times:[],updates:[],files:[],groups:[],incidents:[],managers:[],onboardingQuestions:[],limits:{jobs:2000}}}
describe('backend-connected Task Board presentation',()=>{
 it('uses server records for weekly metrics and keeps out-of-week services out of the status board',async()=>{mocks.api.mockResolvedValue(payload());render(<TaskBoard/>);const metric=await screen.findByText('Services this week');expect(within(metric.closest('section')!).getByText('2')).toBeInTheDocument();expect(screen.getByRole('button',{name:'Status board'})).toHaveClass('active');expect(screen.queryByRole('button',{name:'Open CASE-older'})).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Previous week'}));expect(screen.getByRole('button',{name:'Open CASE-older'})).toBeInTheDocument();expect(screen.queryByRole('button',{name:'Open CASE-one'})).not.toBeInTheDocument();});
 it('keeps the compact eye button connected to the real assignment details',async()=>{mocks.api.mockImplementation((path:string)=>Promise.resolve(path.includes('/files?')?{files:[],total:0,nextOffset:null}:payload()));render(<TaskBoard/>);fireEvent.click(await screen.findByRole('button',{name:'Open CASE-one'}));expect(screen.getByRole('complementary',{name:'Task details panel'})).toHaveTextContent('Service one');expect(screen.queryByRole('dialog')).not.toBeInTheDocument();expect(mocks.api).toHaveBeenCalledWith('/taskboard/state');});
 it('keeps a persistent panel beside the board and exposes every live assignment section',async()=>{
 mocks.api.mockImplementation((path:string)=>Promise.resolve(path.includes('/files?')?{files:[],total:0,nextOffset:null}:payload()));
 render(<TaskBoard/>);
 expect(await screen.findByLabelText('Task details layout')).toHaveValue('pinned');
 expect(screen.queryByRole('complementary',{name:'Task details panel'})).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Open CASE-one'}));
 const panel=screen.getByRole('complementary',{name:'Task details panel'});
 expect(screen.getByRole('heading',{name:'Task Board',level:1}).closest('.tb-workspace-columns')).toHaveClass('tb-workspace-detail-open');
 expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
 expect(within(panel).getByText('Service location',{exact:false})).toBeInTheDocument();
 fireEvent.click(within(panel).getByRole('button',{name:'Crew'}));
 expect(within(panel).getByText('John James')).toBeInTheDocument();
 fireEvent.click(within(panel).getByRole('button',{name:'Activity'}));
 expect(within(panel).getByText('No activity recorded yet.')).toBeInTheDocument();
 fireEvent.click(within(panel).getByRole('button',{name:'Work hours'}));
 expect(within(panel).getByText('No case hours recorded yet.')).toBeInTheDocument();
 fireEvent.click(within(panel).getByRole('button',{name:/Evidence/}));
 expect(within(panel).getByText(/Upload photos/)).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText('Task details layout'),{target:{value:'slide'}});
 expect(await screen.findByRole('dialog',{name:'Service one'})).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Keep beside board'}));
 expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
 expect(screen.getByRole('complementary',{name:'Task details panel'})).toHaveTextContent('Service one');
 fireEvent.click(screen.getByRole('button',{name:'Clear selected task'}));
 expect(screen.queryByRole('complementary',{name:'Task details panel'})).not.toBeInTheDocument();
 expect(screen.getByRole('heading',{name:'Task Board',level:1}).closest('.tb-workspace-columns')).not.toHaveClass('tb-workspace-detail-open');
 });

});
