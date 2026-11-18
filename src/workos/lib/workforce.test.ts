import { expect,it } from 'vitest'
import { matchesToolQuery,canExecuteTool,customerWorkView,sameToolArguments,type ToolGrant,type ToolCall,type WorkRequest } from './workforce'
const grant:ToolGrant={id:'g',agent:'a',connection:'c',tool:'write',mode:'approval',enabled:true,createdBy:'owner'}
const task:WorkRequest={id:'t',customer:'shop',conversation:'c',title:'Content',brief:'Write content',status:'review',output:'PRIVATE DRAFT',guidance:[{actor:'owner',text:'PRIVATE GUIDANCE',at:'2026-11-14'}],createdAt:'2026-11-14'}
it('hides unapproved output and internal guidance from customers',()=>{expect(customerWorkView(task).output).toBeUndefined();expect(customerWorkView(task).guidance).toEqual([])})
it('only exposes delivered output after Studio approval and handoff',()=>{expect(customerWorkView({...task,status:'approved'}).output).toBeUndefined();expect(customerWorkView({...task,status:'delivered'}).output).toBe('PRIVATE DRAFT')})
it('requires human approval for consequential tools',()=>{expect(canExecuteTool(grant,false)).toBe(false);const approval={status:'approved',approvedBy:'owner'} as ToolCall;expect(canExecuteTool(grant,false,approval)).toBe(true)})
it('never executes revoked grants even with human approval',()=>{expect(canExecuteTool({...grant,enabled:false},false,{status:'approved',approvedBy:'owner'} as ToolCall)).toBe(false)})
it('read grants cannot authorize a tool that changes data',()=>{expect(canExecuteTool({...grant,mode:'read'},false)).toBe(false);expect(canExecuteTool({...grant,mode:'read'},true)).toBe(true)})
it('binds approval to exact arguments independent of object key order',()=>{expect(sameToolArguments({text:'A',meta:{x:1,y:2}},{meta:{y:2,x:1},text:'A'})).toBe(true);expect(sameToolArguments({text:'A'},{text:'B'})).toBe(false)})
it('discovers either requested tool name',()=>{const t={name:'microsoft_docs_search',description:'Search documentation'};expect(matchesToolQuery(t,'microsoft_docs_search microsoft_docs_fetch')).toBe(true);expect(matchesToolQuery(t,'delete_invoice')).toBe(false)})
