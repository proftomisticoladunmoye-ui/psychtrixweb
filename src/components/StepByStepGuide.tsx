import { Info, Lightbulb } from 'lucide-react';
import type { AnalysisGuide, GuideScreen } from '../lib/analysisGuides';

// A real screenshot with numbered badges pinned on the exact buttons/fields,
// so the picture matches the numbered steps. Badges use percentage positions,
// so they stay aligned at any display width (nothing is burned into the image).
function AnnotatedScreen({ screen }: { screen: GuideScreen }) {
  return (
    <figure className="my-4">
      <div className="relative inline-block w-full max-w-2xl rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <img src={screen.image} alt={screen.caption || 'Step screenshot'} loading="lazy" className="block w-full" />
        {(screen.pins || []).map((p) => (
          <span
            key={p.n}
            className="absolute z-10 flex items-center justify-center w-6 h-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-500 ring-2 ring-white text-white text-xs font-bold shadow-md"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          >
            {p.n}
          </span>
        ))}
      </div>
      {screen.caption && <figcaption className="mt-1.5 text-xs text-gray-500">{screen.caption}</figcaption>}
    </figure>
  );
}

// Renders one analysis guide: a "when to use" callout, numbered steps (each with
// an optional "why", tip and legacy screenshot), and annotated screenshots whose
// numbered badges match the steps. Reused by the Help section and the in-context
// guide modal.
export function StepByStepGuide({ guide }: { guide: AnalysisGuide }) {
  const screens = guide.screens || [];
  const trailingScreens = screens.filter((s) => s.afterStep == null);

  return (
    <div className="space-y-5">
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex gap-3">
        <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-blue-900">When to use this</p>
          <p className="text-sm text-blue-800 mt-1 leading-relaxed">{guide.whenToUse}</p>
          {guide.prerequisites && (
            <p className="text-xs text-blue-700 mt-2">
              <span className="font-semibold">You’ll need first: </span>{guide.prerequisites}
            </p>
          )}
        </div>
      </div>

      <ol className="space-y-4">
        {guide.steps.map((step, i) => {
          const inlineScreens = screens.filter((s) => s.afterStep === i + 1);
          return (
            <li key={i}>
              <div className="flex gap-4">
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-600 text-white text-sm font-bold flex items-center justify-center">
                  {i + 1}
                </div>
                <div className="flex-1 min-w-0 pt-1">
                  <p className="text-sm text-gray-900 leading-relaxed font-medium">{step.text}</p>
                  {step.why && (
                    <p className="text-sm text-gray-500 leading-relaxed mt-1">{step.why}</p>
                  )}
                  {step.tip && (
                    <p className="mt-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5 flex items-start gap-1.5">
                      <Lightbulb className="w-3.5 h-3.5 flex-shrink-0 mt-px text-amber-600" />
                      <span>{step.tip}</span>
                    </p>
                  )}
                  {step.image && (
                    <img
                      src={step.image}
                      alt={`Step ${i + 1}: ${step.text}`}
                      loading="lazy"
                      className="mt-2.5 rounded-lg border border-gray-200 shadow-sm w-full max-w-xl"
                    />
                  )}
                </div>
              </div>
              {inlineScreens.map((s, k) => (
                <div key={k} className="pl-12"><AnnotatedScreen screen={s} /></div>
              ))}
            </li>
          );
        })}
      </ol>

      {trailingScreens.map((s, k) => <AnnotatedScreen key={k} screen={s} />)}

      {guide.reference && (
        <p className="text-xs text-gray-500 border-t border-gray-100 pt-3">
          <span className="font-medium">Method reference:</span> {guide.reference}
        </p>
      )}
    </div>
  );
}
