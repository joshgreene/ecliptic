import { createRoot } from "react-dom/client";
import { Shell } from "@/components/Shell";
import { ChartPage } from "@/components/ChartPage";
import { TransitsPage } from "@/components/TransitsPage";
import { LibraryPage } from "@/components/LibraryPage";
import { SettingsPage } from "@/components/SettingsPage";
import { ZodiacsPage } from "@/components/ZodiacsPage";
import { ReturnsPage } from "@/components/ReturnsPage";
import { PeoplePage } from "@/components/PeoplePage";
import { ComparePage } from "@/components/ComparePage";
import { CalendarPage } from "@/components/CalendarPage";
import { SharedProvider } from "./shared-demo";
import { usePathname } from "./shims";
import "@/brand/tokens.css";
import "@/app/app.css";
import "./preview.css";
const PAGES: Record<string, () => React.ReactNode> = { "/": ChartPage, "/transits": TransitsPage, "/library": LibraryPage, "/settings": SettingsPage, "/zodiacs": ZodiacsPage, "/returns": ReturnsPage, "/people": PeoplePage, "/compare": ComparePage, "/calendar": CalendarPage };
function App() { const Page = PAGES[usePathname()]; return <><p className="previewbar">Preview. Charts you make stay in this browser. PDF, image and file downloads work only in the full app.</p><SharedProvider><Shell><Page /></Shell></SharedProvider></>; }
createRoot(document.getElementById("root")!).render(<App />);
