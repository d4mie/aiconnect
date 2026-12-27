// The tool calls of a turn as they run: a cyan light while the site's tool works, a check once its
// result is back, and the arguments the visitor's AI chose, so the visitor sees what was searched. A tool
// still working when the answer ended gets a grey light that holds still: since Stop ends the answer without
// waiting for the tool, its result never comes. So does a call that reads as interrupted, whose answer was lost: an
// order that may have gone through never says it failed. The tools the site keeps out of `visibleTools` run without a
// line.
// In a chat with `approval`, a call that waits for the visitor, was declined, expired or was blocked shows its
// approval card in place of its line (ApprovalCard.tsx), whatever `visibleTools` says. A call the visitor approved says
// so on its line, and says in its place that its outcome is unknown once its result can no longer come, so the visitor
// checks before asking for the same action again.
// Once the answer ended, two calls or more that went through without an approval fold into one line that opens their
// list, so the answer stands right under the question. A call that failed, that the visitor approved or whose outcome
// is unknown keeps its own line.
// A `<value#…>` token in an argument stays off the line, which shows the real query or path (#1723). A call that
// failed and is tried again with the same cleaned arguments says Retrying while the next try runs, and leaves once
// that try succeeds, so a visitor does not read Failed twice before the page opens. A call that failed and was not
// tried again still says Failed. Two calls count as the same try only when their whole cleaned arguments match, not
// only the start the line shows, and keep each argument name with its own value, so two different calls whose lines
// read the same stay apart. A call the visitor approved keeps its own line, even when the same action runs again. A
// later call that still shows its approval card has not run, so the earlier failure keeps saying Failed.

import type { ReactNode } from 'react';
import { isToolError } from '@tensorpass/aiconnect';
import type { ToolActivity as Activity } from '../../useAiChat.ts';
import { INTERRUPTED_RESULT } from '../../interruptedCalls.ts';
import { useModuleCopy } from '../../ModuleCopyContext.ts';
import type { ModuleMessages } from '../../moduleMessages.ts';
import { ApprovalCard } from './ApprovalCard.tsx';
import type { ApprovalDetails } from './ApprovalCard.tsx';
import { CheckIcon, DownIcon } from './icons.tsx';
import { argumentRetryKey, argumentSummary } from './toolArgumentText.ts';

type ToolStatus = 'running' | 'stopped' | 'done' | 'failed' | 'retrying';

function statusOf({ result }: Activity, live: boolean): Exclude<ToolStatus, 'retrying'> {
  if (result === null) {
    return live ? 'running' : 'stopped';
  }
  if (result === INTERRUPTED_RESULT) {
    return 'stopped';
  }
  return isToolError(result) ? 'failed' : 'done';
}

function retryKey(activity: Activity, hidden: string): string {
  return `${activity.call.name}\0${argumentRetryKey(activity.call.arguments, hidden)}`;
}

function laterMatches(activity: Activity, index: number, tools: Activity[], hidden: string): Activity[] {
  const key = retryKey(activity, hidden);
  return tools.slice(index + 1).filter((later) => retryKey(later, hidden) === key);
}

// A failed call whose later try with the same cleaned arguments went through. A call the visitor approved keeps its
// line, since the visitor approved each action on its own.
function retriedOk(activity: Activity, index: number, tools: Activity[], hidden: string): boolean {
  return !activity.approval
    && statusOf(activity, false) === 'failed'
    && laterMatches(activity, index, tools, hidden).some((later) => statusOf(later, false) === 'done');
}

// A failed call whose next try with the same cleaned arguments is still running. A call the visitor approved keeps
// saying Failed, even while the same action waits for the visitor again. A later call that shows its approval card
// has not run, so it is not a try in progress either.
function retryingNow(activity: Activity, index: number, tools: Activity[], hidden: string): boolean {
  return !activity.approval
    && statusOf(activity, true) === 'failed'
    && laterMatches(activity, index, tools, hidden)
      .some((later) => later.result === null && !showsCard(later));
}

const STATUS_WORD = {
  running: 'toolRunning', stopped: 'toolStopped', done: 'toolDone', retrying: 'toolRetrying',
} as const;

function ToolRow({ activity, label, live, retrying }: {
  activity: Activity; label?: string; live: boolean; retrying: boolean;
}) {
  const { moduleMessages } = useModuleCopy();
  const status: ToolStatus = retrying ? 'retrying' : statusOf(activity, live);
  const summary = argumentSummary(activity.call.arguments, moduleMessages.toolHiddenValue);
  const approved = activity.approval?.status === 'approved';
  const unknown = approved && status === 'stopped';
  return (
    <li className="aic-tool" data-status={status}>
      <span className="aic-tool-light" aria-hidden="true">{status === 'done' ? <CheckIcon /> : null}</span>
      {label ? <span className="aic-tool-label">{label}</span> : (
        <code className="aic-tool-name">{activity.call.name}</code>
      )}
      {summary ? <span className="aic-tool-args">{summary}</span> : null}
      {approved ? (
        <span className="aic-tool-approved">
          {unknown ? moduleMessages.toolStopped : moduleMessages.approvalApproved}
        </span>
      ) : null}
      {status === 'retrying' ? <span className="aic-tool-retrying">{moduleMessages.toolRetrying}</span> : null}
      {status === 'failed' ? <span className="aic-tool-failed">{moduleMessages.toolFailed}</span> : null}
      {status === 'failed' || status === 'retrying' || unknown ? null : (
        <span className="aic-visually-hidden">{moduleMessages[STATUS_WORD[status]]}</span>
      )}
    </li>
  );
}

// Whether the call went through with nothing left for the visitor to know at a glance: no failure, no approval and no
// unknown outcome.
const foldable = (activity: Activity): boolean => !activity.approval && statusOf(activity, false) === 'done';

function FoldedCalls({ count, children }: { count: number; children: ReactNode }) {
  const { moduleMessages } = useModuleCopy();
  return (
    <li className="aic-tool-fold">
      <details>
        <summary className="aic-tool" data-status="done">
          <span className="aic-tool-light" aria-hidden="true"><CheckIcon /></span>
          <span className="aic-tool-label">{moduleMessages.toolsDone.replace('{count}', String(count))}</span>
          <DownIcon />
        </summary>
        <ul className="aic-tools">{children}</ul>
      </details>
    </li>
  );
}

export interface ToolActivityListProps {
  tools: Activity[];
  // A plain name for each tool, shown in place of the tool's own name.
  labels?: Record<string, string>;
  // Whether the answer of this turn is still coming.
  live?: boolean;
  // What a call that waits for the visitor will do, drawn by the site. The card shows the call's arguments without it.
  approvalDetails?: ApprovalDetails;
}

// Whether the call shows its approval card in place of its line.
const showsCard = ({ approval }: Activity): boolean => Boolean(approval && approval.status !== 'approved');

// The action's name on its card: the site's label, the tool's title, or its name when the site shows the tool.
export function approvalLabel(activity: Activity, copy: ModuleMessages, labels?: Record<string, string>): string {
  const { name } = activity.call;
  return labels?.[name] ?? activity.approval?.title ?? (activity.visible === false ? copy.approvalAction : name);
}

function ApprovalItem({ activity, labels, live, approvalDetails }: Omit<ToolActivityListProps, 'tools'> & {
  activity: Activity;
}) {
  const { moduleMessages } = useModuleCopy();
  return (
    <li className="aic-approval-item">
      <ApprovalCard activity={activity} label={approvalLabel(activity, moduleMessages, labels)} live={live ?? true}
        details={approvalDetails?.(activity.call)} />
    </li>
  );
}

export function ToolActivityList({ tools, labels, live = true, approvalDetails }: ToolActivityListProps) {
  const { moduleMessages } = useModuleCopy();
  const hidden = moduleMessages.toolHiddenValue;
  const shown = tools.filter((activity, index) => {
    if (activity.visible === false && !showsCard(activity)) {
      return false;
    }
    return !retriedOk(activity, index, tools, hidden);
  });
  if (shown.length === 0) {
    return null;
  }
  const folded = live ? [] : shown.filter(foldable);
  const folds = folded.length > 1;
  const row = (activity: Activity, index: number) => {
    const at = tools.indexOf(activity);
    return showsCard(activity) ? (
      <ApprovalItem key={`${index}:${activity.call.id}`} activity={activity} labels={labels} live={live}
        approvalDetails={approvalDetails} />
    ) : (
      <ToolRow key={`${index}:${activity.call.id}`} activity={activity} label={labels?.[activity.call.name]}
        live={live} retrying={live && retryingNow(activity, at, tools, hidden)} />
    );
  };
  return (
    <ul className="aic-tools" tabIndex={-1}>
      {folds ? <FoldedCalls count={folded.length}>{folded.map(row)}</FoldedCalls> : null}
      {(folds ? shown.filter((activity) => !foldable(activity)) : shown).map(row)}
    </ul>
  );
}
