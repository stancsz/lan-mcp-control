import { writeFile } from 'node:fs/promises';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
if (process.argv[2]) await writeFile(process.argv[2], String(process.pid));
const s = new Server({name:'fixture',version:'1'}, {capabilities:{tools:{}}});
s.setRequestHandler(ListToolsRequestSchema, async () => {
  if (process.argv[2]) throw new Error('Fixture list failure');
  return {tools:[{name:'echo',inputSchema:{type:'object',properties:{value:{type:'string'}}}}]};
});
s.setRequestHandler(CallToolRequestSchema, async req => ({content:[{type:'text',text:req.params.arguments.value}]}));
await s.connect(new StdioServerTransport());
