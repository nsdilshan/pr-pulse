import type { ChannelPrRef, PrItem } from '@/types/pr';

export const DEFAULT_MESSAGE_TEMPLATE = [
  '👋 PR Review Request',
  '',
  'Hi team,',
  '',
  'The following PR(s) are ready for review:',
  '',
  '{{pr_list}}',
  '',
  'Please take a look when you get a chance and share your feedback.',
  '',
  'Thanks!',
].join('\n');

export function toChannelPrRef(pr: PrItem): ChannelPrRef {
  return {
    title: pr.title,
    number: pr.number,
    repoFullName: pr.repoFullName,
    url: pr.url,
    authorLogin: pr.authorLogin,
  };
}

/** One markdown link per PR — avoids bare URL lines that Teams also unfurls/duplicates. */
function formatPrListLine(pr: ChannelPrRef): string {
  return `- [${pr.repoFullName} #${pr.number}](${pr.url}): ${pr.title}`;
}

export function renderChannelMessage(
  template: string,
  prs: ChannelPrRef[],
  senderLogin?: string | null,
): string {
  const prList = prs.map(formatPrListLine).join('\n');
  const sender = senderLogin?.trim() || 'someone';

  return template
    .replaceAll('{{pr_list}}', prList)
    .replaceAll('{{count}}', String(prs.length))
    .replaceAll('{{sender}}', sender);
}
