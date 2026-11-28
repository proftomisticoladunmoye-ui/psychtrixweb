// Register every Chart.js controller, element and scale ONCE, app-wide.
//
// Previously each analysis component registered only the Chart.js pieces it used
// (CTT registered ArcElement + LinearScale, etc.). Chart.js keeps a single global
// registry, so a chart only worked if some earlier-loaded component had already
// registered the pieces it needed. Opening a chart screen first — e.g. Validity
// Analysis → Construct Validity straight after sign-in — left ArcElement and
// LinearScale unregistered, and rendering the doughnut/scree charts threw
// "arc is not a registered element" / "linear is not a registered scale",
// which white-screened the whole tab. Registering all registerables here, from
// the app entry, makes every chart work regardless of navigation order.
import { Chart as ChartJS, registerables } from 'chart.js';

ChartJS.register(...registerables);
