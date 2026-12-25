import { DOCS, REPO, docs } from './site';

export interface Question {
  readonly q: string;
  /** Plain HTML, written here and nowhere else. */
  readonly a: string;
}

const a = (href: string, text: string) => `<a href="${href}">${text}</a>`;

export const QUESTIONS: readonly Question[] = [
  {
    q: 'What is an MCP gateway?',
    a: `<p>An MCP gateway is a server that sits between AI agents and the tools they call over the Model Context Protocol. Agents connect to the gateway instead of to each tool. The gateway knows which agent is calling, decides whether the call may run, adds the credentials and keeps a log.</p><p>Splicedock is an MCP gateway you run yourself. Besides MCP servers, it can offer HTTP APIs, command-line programs and skills as tools.</p>`,
  },
  {
    q: 'How is it different from an API gateway or an AI gateway?',
    a: `<p>An API gateway routes web requests to services. An AI gateway usually sits between an application and model providers, and handles keys, budgets and model choice. An MCP gateway sits on the other side of the model, between the agent and its tools. Splicedock never sees your prompts, only the tool calls that come out of them.</p>`,
  },
  {
    q: 'Which agents can connect?',
    a: `<p>Any MCP client that supports Streamable HTTP and an Authorization header. The recordings on this page use Claude Code and Codex. Cursor and Pi take the same address and header in their <code>mcp.json</code>, and your own agent can use any MCP client library. ${a(docs('connect', 'client'), 'How to connect a client')}.</p>`,
  },
  {
    q: 'How do I limit which tools an agent can use?',
    a: `<p>Give each agent its own profile and token. A profile lists the tools the agent may use, and everything else is missing from its tool list. Policies then look at each call: allow <code>gh repo view</code>, refuse <code>gh secret</code>, and ask a person before <code>gh repo delete</code>. Rules can also compare argument values, such as an amount or a path. ${a(docs('access-policy'), 'Access policy')}.</p>`,
  },
  {
    q: 'How do I keep API keys out of mcp.json?',
    a: `<p>The agent only holds a token for the gateway. Keys for the tools stay behind it: Splicedock reads them from the environment or from Vault, or gets a short-lived token for the profile, and adds them when the call leaves. If a command such as <code>gh</code> prints the injected secret as it is, it is removed from the output. ${a(docs('credentials'), 'Credentials')}.</p>`,
  },
  {
    q: 'What happens while a call waits for approval?',
    a: `<p>The agent gets an answer straight away: approval is required, and here is its id. It can wait for the decision with <code>approvals__wait</code>. After you approve, it repeats the same call. The approval covers that one call: if any argument is different, it needs a new one. If nobody answers in ten minutes, nothing runs. ${a(docs('policies', 'approval'), 'Policies and approvals')}.</p>`,
  },
  {
    q: 'Do too many tools fill up the context?',
    a: `<p>They can, because many clients load every tool definition into the context. Profiles help: each agent sees only the tools on its list. Code Mode saves context in another way: the agent writes a short script, the gateway runs it in a sandbox with access to that agent’s tools, and only the result and a short list of the calls go back. The tool list itself stays the same. ${a(docs('code-mode'), 'Code Mode')}.</p>`,
  },
  {
    q: 'Can a gateway stop prompt injection or tool poisoning?',
    a: `<p>It can reduce the damage, not rule it out. Profiles limit what a tricked agent can reach, policies limit the arguments, and approvals put a person in front of the calls you choose. If you turn it on, MCP Guard adds a review of each MCP server’s tool descriptions and a search for common secret formats in what goes in and out. No filter recognises every attack, so start with narrow profiles.</p>`,
  },
  {
    q: 'What does it need to run?',
    a: `<p>Node.js 22 or later, or a container runtime. SQLite is built in and enough for one instance. Several replicas need PostgreSQL. There is no hosted version and no account. ${a(docs('self-hosting'), 'Self-hosting guide')}.</p>`,
  },
  {
    q: 'What does the audit log contain?',
    a: `<p>The time, the tool, the decision, the rule, if one decided, and the number of arguments. The arguments themselves are left out, because they may contain private data. A call that waits for approval is stored with its arguments, so that you can review it. Metrics are available for Prometheus and traces over OTLP. ${a(docs('observability'), 'Observability')}.</p>`,
  },
  {
    q: 'Is it free, and who maintains it?',
    a: `<p>Splicedock is open source under the MIT licence. Kamil Rybacki maintains it. ${a(REPO, 'The source')}, ${a(`${REPO}/blob/main/SECURITY.md`, 'security policy')} and ${a(`${REPO}/blob/main/CHANGELOG.md`, 'changelog')} are on GitHub, and the ${a(DOCS, 'documentation')} is public.</p>`,
  },
];
