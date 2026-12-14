import {act} from "react";
import {createRoot,type Root} from "react-dom/client";
import {it,expect,vi,afterEach} from "vitest";
import {firstLink,linkMetadata,StoredLinkPreview,useLinkPreview,LinkPreview} from "./LinkPreview";
vi.mock("../../api/services",()=>({useServices:()=>({resolved:{indexerUrl:"https://indexer.example"}})}));
let root:Root|undefined,host:HTMLDivElement|undefined;
afterEach(async()=>{if(root)await act(async()=>root!.unmount());host?.remove();vi.useRealTimers();vi.unstubAllGlobals();});
const value={url:"https://example.com/article",title:"A title",description:"Some information",siteName:"Example",image:"https://example.com/card.jpg"};
it("binds metadata to the first actual link and rejects unsafe URLs",()=>{
 expect(firstLink("Read [this](https://example.com/article). More.")).toBe(value.url);
 expect(linkMetadata({...value,url:"javascript:alert(1)"},value.url)).toBeUndefined();
 expect(linkMetadata({...value,url:"https://other.example"},value.url)).toBeUndefined();
 expect(linkMetadata({...value,image:"javascript:alert(1)"},value.url)?.image).toBeUndefined();
});
it("hides attached-media previews and closes a visible card",async()=>{
 host=document.createElement("div");document.body.append(host);root=createRoot(host);
 await act(async()=>root!.render(<StoredLinkPreview raw={value} text={value.url} hasMedia/>));expect(host.querySelector("a")).toBeNull();
 await act(async()=>root!.render(<StoredLinkPreview raw={value} text={value.url}/>));expect(host.querySelector("a")!.href).toBe(value.url);
 expect(host.querySelector("img")!.src).toContain("https://indexer.example/v1/link-preview/image?");
 await act(async()=>host!.querySelector<HTMLButtonElement>("button")!.click());expect(host.querySelector("a")).toBeNull();
});
it("fetches only while composing and drops stale previews on URL or media changes",async()=>{
 vi.useFakeTimers();const fetcher=vi.fn().mockResolvedValue(Response.json(value));vi.stubGlobal("fetch",fetcher);
 let stored:any;function Composer({text,media=false}:{text:string;media?:boolean}){const link=useLinkPreview(text,media);stored=link.preview;return link.preview?<LinkPreview value={link.preview} onClose={link.dismiss}/>:null;}
 host=document.createElement("div");root=createRoot(host);
 await act(async()=>root!.render(<Composer text={value.url}/>));await act(async()=>{vi.advanceTimersByTime(500);});expect(fetcher).toHaveBeenCalledTimes(1);expect(stored).toEqual(value);
 await act(async()=>root!.render(<Composer text={value.url} media/>));expect(stored).toBeUndefined();
 await act(async()=>root!.render(<Composer text="https://different.example/"/>));expect(stored).toBeUndefined();
});
it("retains a dismissed preview when reopening a draft",async()=>{
 vi.useFakeTimers();const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);let stored:any;
 function Composer(){const link=useLinkPreview(value.url,false,null);stored=link.stored;return null;}
 host=document.createElement("div");root=createRoot(host);await act(async()=>root!.render(<Composer/>));await act(async()=>{vi.advanceTimersByTime(600);});expect(stored).toBeNull();expect(fetcher).not.toHaveBeenCalled();
});

const prUrl = "https://github.com/example/repo/pull/42/files?view=split";
const canonicalPr = "https://github.com/example/repo/pull/42";
const prResponse = {
  number: 42, title: "Document the preview", state: "closed", merged: true,
  base: { repo: { full_name: "Example/Repo", private: false } },
  user: { login: "contributor" }, additions: 11, deletions: 3, changed_files: 2,
};

it("finds a PR after other links, shows a no-request fallback, and only loads on request", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json(prResponse));
  vi.stubGlobal("fetch", fetcher);
  let stored: ReturnType<typeof useLinkPreview>["stored"];
  function Composer({ text }: { text: string }) {
    const link = useLinkPreview(text, false, undefined, { githubPr: true });
    stored = link.stored;
    return link.preview ? <LinkPreview value={link.preview} github={link.github} onClose={link.dismiss}/> : null;
  }
  host = document.createElement("div");
  root = createRoot(host);
  await act(async () => root!.render(<Composer text="Looking at this change"/>));
  expect(host.querySelector("button")).toBeNull();
  await act(async () => root!.render(<Composer text={`Read https://example.org/first then [PR](${prUrl}#diff)`}/>));
  expect(host.querySelector("a")?.href).toBe(canonicalPr);
  expect(host.textContent).toContain("example/repo #42");
  expect(fetcher).not.toHaveBeenCalled();
  await act(async () => host!.querySelector<HTMLButtonElement>(".github-pr-load button")!.click());
  expect(fetcher).toHaveBeenCalledExactlyOnceWith("https://api.github.com/repos/example/repo/pulls/42",
    expect.objectContaining({ credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" }));
  expect(host.textContent).toContain("Document the preview");
  expect(host.textContent).toContain("Merged");
  expect(stored).toMatchObject({ url: canonicalPr, githubPr: { state: "merged", author: "contributor", additions: 11, deletions: 3, changedFiles: 2 } });
  await act(async () => host!.querySelector<HTMLButtonElement>('[aria-label="Remove link preview"]')!.click());
  expect(host.querySelector("a")).toBeNull();
  expect(stored).toBeNull();
});

it("does not look up private drafts, aborts on visibility changes, and retains a usable fallback", async () => {
  let release!: (value: Response) => void;
  const fetcher = vi.fn()
    .mockImplementationOnce(() => new Promise<Response>(resolve => { release = resolve; }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", fetcher);
  let stored: ReturnType<typeof useLinkPreview>["stored"];
  function Composer({ enabled }: { enabled: boolean }) {
    const link = useLinkPreview(prUrl, false, undefined, { enabled, githubPr: true });
    stored = link.stored;
    return link.preview ? <LinkPreview value={link.preview} github={link.github}/> : null;
  }
  host = document.createElement("div");
  root = createRoot(host);
  await act(async () => root!.render(<Composer enabled={false}/>));
  expect(host.querySelector("a")).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
  await act(async () => root!.render(<Composer enabled/>));
  await act(async () => host!.querySelector<HTMLButtonElement>(".github-pr-load button")!.click());
  const signal = fetcher.mock.calls[0]![1].signal as AbortSignal;
  await act(async () => root!.render(<Composer enabled={false}/>));
  expect(signal.aborted).toBe(true);
  await act(async () => release(Response.json(prResponse)));
  expect(stored).toBeUndefined();
  await act(async () => root!.render(<Composer enabled/>));
  expect(fetcher).toHaveBeenCalledTimes(1);
  await act(async () => host!.querySelector<HTMLButtonElement>(".github-pr-load button")!.click());
  expect(host.querySelector('[role="status"]')?.textContent).toContain("GitHub details unavailable");
  expect(host.querySelector("a")?.href).toBe(canonicalPr);
});

it("renders stored PR details as a canonical card without requests or an image proxy", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const snapshot = { ...value, url: prUrl, githubPr: { state: "open", author: "contributor", changedFiles: 1 } };
  const text = `https://elsewhere.example/story and ${prUrl}#diff`;
  host = document.createElement("div");
  root = createRoot(host);
  await act(async () => root!.render(<StoredLinkPreview raw={JSON.stringify(snapshot)} text={text}/>));
  expect(host.querySelector("a")?.href).toBe(canonicalPr);
  expect(host.querySelector("a")?.rel).toBe("noopener noreferrer");
  expect(host.textContent).toContain("Open");
  expect(host.textContent).toContain("1 file");
  expect(host.textContent).toContain("Snapshot saved by the poster");
  expect(host.querySelector("img, .github-pr-load")).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
  await act(async () => root!.render(<StoredLinkPreview raw={snapshot} text={text.replace("/42/", "/43/")}/>));
  expect(host.querySelector("a")).toBeNull();
  await act(async () => root!.render(<StoredLinkPreview raw="null" text={text}/>));
  expect(host.querySelector("a")).toBeNull();
});

it("keeps formatted and long GitHub PR URLs off the generic lookup path", async () => {
  vi.useFakeTimers();
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  function Composer({ text }: { text: string }) {
    const link = useLinkPreview(text, false, undefined, { githubPr: true });
    return link.preview ? <LinkPreview value={link.preview} github={link.github}/> : null;
  }
  host = document.createElement("div");
  root = createRoot(host);
  for (const text of [
    `https://example.org/notes and **[PR](${canonicalPr})**`,
    `${canonicalPr}/commits/abcd?filter=${"a".repeat(3000)}`,
  ]) {
    await act(async () => root!.render(<Composer text={text}/>));
    await act(async () => { vi.advanceTimersByTime(600); });
    expect(host.querySelector("a")?.href).toBe(canonicalPr);
    expect(fetcher).not.toHaveBeenCalled();
  }
  await act(async () => root!.render(<Composer text={`${canonicalPr}/unsupported%2fpath`}/>));
  await act(async () => { vi.advanceTimersByTime(600); });
  expect(host.querySelector("a")).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
});
