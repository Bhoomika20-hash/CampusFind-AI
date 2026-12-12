import React from 'react';
import { Check, Clock, AlertCircle, Archive } from 'lucide-react';
import { TIMELINE_STAGES } from '../i18n/translations.ts';
import type { RecoveryHistoryEntry } from '../types.ts';

interface StatusTimelineProps {
  currentStatus: string;
  history: RecoveryHistoryEntry[];
}

export const StatusTimeline: React.FC<StatusTimelineProps> = ({ currentStatus, history }) => {
  const isTerminalAlt = currentStatus === 'Rejected' || currentStatus === 'Archived';
  const currentIdx = TIMELINE_STAGES.indexOf(currentStatus as (typeof TIMELINE_STAGES)[number]);

  const stageTimestampMap = new Map<string, RecoveryHistoryEntry>();
  for (const h of history) {
    stageTimestampMap.set(h.status, h);
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-9 gap-2">
        {TIMELINE_STAGES.map((stage, idx) => {
          const completed = currentIdx >= 0 && idx < currentIdx;
          const active = stage === currentStatus;
          const entry = stageTimestampMap.get(stage);

          return (
            <div
              key={stage}
              className={`p-3 rounded-lg border transition-colors ${
                active
                  ? 'border-[#6C5CE7] bg-[#6C5CE7]/8'
                  : completed
                    ? 'border-[#00C9A7]/50 bg-[#00C9A7]/6'
                    : 'border-[#E5E7F2] bg-[#F7F7FF]'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-mono-num text-[11px] text-[#4F5D75]">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                {completed ? (
                  <Check className="w-3.5 h-3.5 text-[#00C9A7]" />
                ) : active ? (
                  <Clock className="w-3.5 h-3.5 text-[#6C5CE7]" />
                ) : null}
              </div>
              <div
                className={`text-xs font-semibold leading-snug ${
                  active ? 'text-[#6C5CE7]' : completed ? 'text-[#172033]' : 'text-[#6B7890]'
                }`}
              >
                {stage}
              </div>
              {entry && (
                <div className="mt-1 font-mono-num text-[10px] text-[#4F5D75]">
                  {new Date(entry.createdAt).toLocaleDateString()}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {isTerminalAlt && (
        <div
          className={`flex items-center gap-2.5 p-3.5 rounded-lg border text-sm font-medium ${
            currentStatus === 'Rejected'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-slate-200 bg-slate-100 text-slate-700'
          }`}
        >
          {currentStatus === 'Rejected' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <Archive className="w-4 h-4 shrink-0" />
          )}
          <span>Current Status: {currentStatus}</span>
        </div>
      )}

      {history.length > 0 && (
        <div className="border-t border-[#E5E7F2] pt-4 space-y-2.5">
          <h4 className="text-xs font-semibold text-[#4F5D75]">Audit & Timestamp Trail</h4>
          <div className="divide-y divide-[#EEF0FA]">
            {history.map((h) => (
              <div key={h.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div className="text-sm text-[#172033]">
                  <span className="font-semibold text-[#6C5CE7]">{h.status}</span>
                  <span className="mx-2 text-[#9AA4B8]" aria-hidden="true">·</span>
                  <span>{h.note}</span>
                </div>
                <span className="font-mono-num text-xs text-[#4F5D75] shrink-0">
                  {new Date(h.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
