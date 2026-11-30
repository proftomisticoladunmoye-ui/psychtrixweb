import { useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { GUIDES, VIEW_GUIDES } from '../lib/analysisGuides';
import { StepByStepGuide } from './StepByStepGuide';

// Contextual "how to run this analysis" launcher. Rendered once in App above the
// current view and keyed to it, so every analysis screen gets a guide button
// without editing each analysis component. Opens a modal with the numbered
// step-by-step guide; when a view has several tools (Validity Analysis) the
// modal lets the user switch between them.
export function AnalysisGuideButton({ view }: { view: string }) {
  const ids = VIEW_GUIDES[view];
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  if (!ids || ids.length === 0) return null;
  const current = GUIDES[activeId ?? ids[0]];

  return (
    <div className="mb-4 flex items-center justify-end gap-2">
      <span className="text-sm text-gray-500 hidden sm:inline">New to this analysis?</span>
      <button
        onClick={() => { setActiveId(ids[0]); setOpen(true); }}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium shadow-sm hover:bg-blue-700 transition"
      >
        <BookOpen className="w-4 h-4" />
        Step-by-step guide
      </button>

      {open && current && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center p-4 overflow-y-auto"
          onClick={() => setOpen(false)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl w-full max-w-3xl my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 sticky top-0 bg-white rounded-t-xl">
              <div className="flex items-center gap-2 min-w-0">
                <BookOpen className="w-5 h-5 text-blue-600 flex-shrink-0" />
                <h3 className="text-lg font-bold text-gray-900 truncate">{current.title}</h3>
              </div>
              <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {ids.length > 1 && (
              <div className="px-6 pt-4 flex flex-wrap gap-2 border-b border-gray-100 pb-4">
                {ids.map((id) => (
                  <button
                    key={id}
                    onClick={() => setActiveId(id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                      (activeId ?? ids[0]) === id
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    {GUIDES[id].title}
                  </button>
                ))}
              </div>
            )}

            <div className="px-6 py-5 max-h-[70vh] overflow-y-auto">
              <StepByStepGuide guide={current} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
