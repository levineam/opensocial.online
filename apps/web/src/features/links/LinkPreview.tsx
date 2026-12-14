import { useEffect, useRef, useState } from "react";
import { useServices } from "../../api/services";
import { Icon } from "../../components/Icon";
import { fetchPublicPullRequest, githubPullRequest, isGitHubPullRequestLink, pullRequestDetails, pullRequestTitle, type PullRequestDetails } from "./githubPullRequest";
import "./links.css";

export interface LinkMetadata {
  url: string;
  title: string;
  description: string;
  siteName: string;
  image?: string;
  githubPr?: PullRequestDetails;
}

function httpUrl(value: unknown): string | undefined {
  try {
    if (typeof value !== "string" || value.length > 2048) return;
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return;
    url.hash = "";
    return url.href;
  } catch { return; }
}

function cleanLink(value: string | undefined) {
  return httpUrl(value?.replace(/[),.!?:;]+$/, ""));
}

export function firstLink(text: string): string | undefined {
  return cleanLink(text.match(/https?:\/\/[^\s<>\]"']+/i)?.[0]);
}

function firstGitHubLink(text: string): string | undefined {
  for (const [match] of text.matchAll(/https?:\/\/[^\s<>\]"']+/gi)) {
    // Trim closing Markdown delimiters as well as prose punctuation.
    const url = githubPullRequest(match.replace(/[),.!?:;*_~`]+$/, ""))?.url;
    if (url) return url;
  }
}

export function linkMetadata(raw: unknown, text: string): LinkMetadata | undefined {
  try {
    const value = typeof raw === "string" ? JSON.parse(raw) : raw as LinkMetadata | null;
    const url = httpUrl(value?.url);
    if (!url || typeof value.title !== "string" || !value.title) return;
    const pr = githubPullRequest(url);
    if (pr ? pr.url !== firstGitHubLink(text) : isGitHubPullRequestLink(url) || url !== firstLink(text)) return;
    if (pr) {
      const details = pullRequestDetails(value.githubPr);
      return {
        url: pr.url, siteName: "GitHub", description: "",
        title: pullRequestTitle(value.title) ?? `${pr.owner}/${pr.repo} #${pr.number}`,
        ...(details && { githubPr: details }),
      };
    }
    const image = httpUrl(value.image);
    return {
      url, title: value.title.slice(0, 240),
      description: typeof value.description === "string" ? value.description.slice(0, 500) : "",
      siteName: typeof value.siteName === "string" ? value.siteName.slice(0, 80) : new URL(url).hostname,
      ...(image && { image }),
    };
  } catch { return; }
}

export function useLinkPreview(text: string, hasMedia: boolean, initial?: LinkMetadata | null, options?: {
  enabled?: boolean;
  githubPr?: boolean;
}) {
  const { resolved } = useServices();
  const previewUrl = (source: string) => (options?.githubPr ? firstGitHubLink(source) : undefined) ?? firstLink(source);
  const url = previewUrl(text);
  const ref = githubPullRequest(url);
  const isPullRequest = !!ref || isGitHubPullRequestLink(url);
  const [dismissed, setDismissed] = useState<string | undefined>(initial === null ? url : undefined);
  const [value, setValue] = useState<LinkMetadata | undefined>(initial ?? undefined);
  const [loading, setLoading] = useState(false);
  const [githubLoading, setGithubLoading] = useState<string>();
  const [githubError, setGithubError] = useState<string>();
  const request = useRef<AbortController | undefined>(undefined);
  const enabled = options?.enabled !== false;
  const visible = enabled && !hasMedia && url !== dismissed;
  const showGitHub = visible && !!ref && options?.githubPr === true;
  const current = value?.url === url ? linkMetadata(value, text) : undefined;
  const fallback = url && ref ? { url, title: `${ref.owner}/${ref.repo} #${ref.number}`, siteName: "GitHub", description: "" } : undefined;
  const preview = !visible ? undefined : showGitHub ? current ?? fallback : isPullRequest ? undefined : current;

  const restore = (saved: LinkMetadata | null | undefined, savedText = text) => {
    setValue(saved ?? undefined);
    setDismissed(saved === null ? previewUrl(savedText) : undefined);
  };

  useEffect(() => {
    if (!visible || !url || isPullRequest || !resolved.indexerUrl || value?.url === url) {
      setLoading(false);
      return;
    }
    const abort = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => void fetch(`${resolved.indexerUrl}/v1/link-preview?${new URLSearchParams({ url })}`, {
      signal: abort.signal, credentials: "omit", referrerPolicy: "no-referrer",
    }).then(async response => response.ok ? linkMetadata(await response.json(), text) : undefined)
      .then(next => { if (!abort.signal.aborted) setValue(next); }).catch(() => {})
      .finally(() => { if (!abort.signal.aborted) setLoading(false); }), 450);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [url, visible, isPullRequest, resolved.indexerUrl, value?.url]);

  useEffect(() => {
    setGithubLoading(undefined);
    setGithubError(undefined);
    return () => {
      const previous = request.current;
      request.current = undefined;
      previous?.abort();
    };
  }, [url, showGitHub]);

  async function loadGitHub() {
    if (!showGitHub || !url || !ref || !fallback || githubLoading === url || current?.githubPr) return;
    request.current?.abort();
    const abort = new AbortController();
    request.current = abort;
    setGithubLoading(url);
    setGithubError(undefined);
    const timer = setTimeout(() => abort.abort(), 6000);
    try {
      const { title, details } = await fetchPublicPullRequest(ref, abort.signal);
      if (!abort.signal.aborted) setValue({ ...fallback, title, githubPr: details });
    } catch {
      if (request.current === abort) setGithubError(url);
    } finally {
      clearTimeout(timer);
      if (request.current === abort) setGithubLoading(undefined);
    }
  }

  return {
    restore, preview,
    stored: enabled && url && url === dismissed ? null : preview,
    loading: visible && (isPullRequest ? githubLoading === url : loading),
    dismiss: () => setDismissed(url),
    github: showGitHub && !current?.githubPr ? {
      load: loadGitHub, loading: githubLoading === url, failed: githubError === url,
    } : undefined,
  };
}

export function LinkPreview({ value, onClose, github }: {
  value: LinkMetadata;
  onClose?: () => void;
  github?: { load: () => void; loading: boolean; failed: boolean };
}) {
  const { resolved } = useServices();
  const [hidden, setHidden] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => { setHidden(false); setImageFailed(false); }, [value.url, value.image]);
  if (hidden) return null;
  const pr = githubPullRequest(value.url);
  if (!pr && isGitHubPullRequestLink(value.url)) return null;
  const details = pr ? value.githubPr : undefined;
  return <div className="social-link-preview" data-post-control>
    <a href={pr?.url ?? value.url} target="_blank" rel="noopener noreferrer">
      {!pr && value.image && !imageFailed && resolved.indexerUrl && <img loading="lazy" src={`${resolved.indexerUrl}/v1/link-preview/image?${new URLSearchParams({ url: value.image })}`} alt="" referrerPolicy="no-referrer" onError={() => setImageFailed(true)}/>}
      <div>
        <small>{pr ? `GitHub · ${pr.owner}/${pr.repo} #${pr.number}` : value.siteName}</small>
        <strong>{pr && !details && value.title === `${pr.owner}/${pr.repo} #${pr.number}` ? "Pull request" : value.title}</strong>
        {details && <span className="github-pr-stats">
          <span className={`github-pr-state github-pr-${details.state}`}>{details.state === "merged" ? "Merged" : details.state === "closed" ? "Closed" : "Open"}</span>
          {details.author && <span>@{details.author}</span>}
          {details.changedFiles !== undefined && <span>{details.changedFiles} {details.changedFiles === 1 ? "file" : "files"}</span>}
          {details.additions !== undefined && <span className="github-pr-additions" aria-label={`${details.additions} lines added`}>+{details.additions}</span>}
          {details.deletions !== undefined && <span className="github-pr-deletions" aria-label={`${details.deletions} lines removed`}>−{details.deletions}</span>}
        </span>}
        {details && !onClose && <small>Snapshot saved by the poster</small>}
        {!pr && value.description && <p>{value.description}</p>}
      </div>
    </a>
    <button type="button" className="icon-button" aria-label="Remove link preview" onClick={() => { setHidden(true); onClose?.(); }}><Icon name="close" size={16}/></button>
    {github && <div className="github-pr-load">
      <button type="button" className="btn btn-ghost" disabled={github.loading} onClick={github.load}>Load details from GitHub</button>
      {github.loading && <span role="status">Loading GitHub details…</span>}
      {github.failed && <span role="status">GitHub details unavailable. The link still works.</span>}
    </div>}
  </div>;
}

export function StoredLinkPreview({ raw, text, hasMedia = false }: { raw: unknown; text: string; hasMedia?: boolean }) {
  const value = hasMedia ? undefined : linkMetadata(raw, text);
  return value ? <LinkPreview value={value}/> : null;
}
