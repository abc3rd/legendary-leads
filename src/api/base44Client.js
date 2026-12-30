import { toast } from '@/components/ui/use-toast';
import { createSovereign } from './sovereign';
import { schema } from './schema';
import { functions } from './functions';
import { makeAI } from './ai';
import { makeAgents } from './agents';
import { answerChat } from './leadFinder';

export const APP_NAME = 'Legendary Leads';

// The pages keep calling `base44`, but it now talks to Omega UI's own database.
export const { base44, supabase } = createSovereign({
  prefix: 'legendary',
  appName: APP_NAME,
  url: import.meta.env.VITE_SUPABASE_URL,
  key: import.meta.env.VITE_SUPABASE_ANON_KEY,
  schema,
  functions,
  integrations: (tools) => ({ ...makeAI('legendary')(tools) }),
  agents: (tools) => makeAgents('legendary-chats', (chat) => answerChat(chat, tools)),
  onNotOn: (message) => toast({ title: message }),
});
