import { Info, Lightbulb } from 'lucide-react';
import type { AnalysisGuide } from '../lib/analysisGuides';

// Renders one analysis guide: a "when to use" callout, numbered steps (with
// optional screenshots and tips), and an optional method reference. Reused by
// the Help section and the in-context guide modal.
export function StepByStepGuide({ guide }: { guide: AnalysisGuide }) {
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
        {guide.steps.map((step, i) => (
          <li key={i} className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-600 text-white text-sm font-bold flex items-center justify-center">
              {i + 1}
            </div>
            <div className="flex-1 min-w-0 pt-1">
              <p className="text-sm text-gray-800 leading-relaxed">{step.text}</p>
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
          </li>
        ))}
      </ol>

      {guide.reference && (
        <p className="text-xs text-gray-500 border-t border-gray-100 pt-3">
          <span className="font-medium">Method reference:</span> {guide.reference}
        </p>
      )}
    </div>
  );
}
