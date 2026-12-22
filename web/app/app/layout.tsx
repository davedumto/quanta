import "../page.css";
import "../demo/demo.css";
import "./app.css";
import "./qv.css";
import { AppMotionProvider } from "./motion-provider";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppMotionProvider>{children}</AppMotionProvider>;
}
