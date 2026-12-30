// AI calls go to Omega UI's own server function (omega-ai). It answers "not
// switched on" until the owner adds an AI key there.
const MAX_FILE = 7_000_000;

async function inline(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('That file could not be read.');
  const blob = await res.blob();
  if (blob.size > MAX_FILE) throw new Error('That file is too large for AI (7 MB at most).');
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('That file could not be read.'));
    reader.readAsDataURL(blob);
  });
  return { type: blob.type || 'application/octet-stream', data };
}

export const makeAI = (app) => ({ supabase, notOn, fail }) => {
  async function InvokeLLM({ prompt, response_json_schema, file_urls }) {
    const urls = (Array.isArray(file_urls) ? file_urls : [file_urls]).filter(Boolean);
    const files = await Promise.all(urls.map(inline));
    const { data, error } = await supabase.functions.invoke('omega-ai', { body: { app, prompt, response_json_schema, files } });
    if (!error) return data.result;
    const said = await error.context?.json?.().catch(() => null);
    if (said?.code === 'not_on') throw notOn('AI');
    throw fail(said?.error || 'AI is unavailable right now.', error.context?.status || 500);
  }
  return {
    InvokeLLM,
    async ExtractDataFromUploadedFile({ file_url, json_schema }) {
      const output = await InvokeLLM({
        prompt: 'Read the attached file and return its content in the requested JSON shape. Use only what the file says.',
        response_json_schema: json_schema,
        file_urls: [file_url],
      });
      return { status: 'success', output };
    },
  };
};
