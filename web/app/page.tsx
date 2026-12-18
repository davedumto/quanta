import { Console } from "@/components/site/console";
import { Footer } from "@/components/site/footer";
import { Hero } from "@/components/site/hero";
import { Lifecycle } from "@/components/site/lifecycle";
import { Nav } from "@/components/site/nav";
import { Passport } from "@/components/site/passport";
import { Policy } from "@/components/site/policy";
import { Proof } from "@/components/site/proof";
import { Threat } from "@/components/site/threat";

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Nav />
      <main id="main" tabIndex={-1} className="outline-none">
        <Hero />
        <Threat />
        <div className="paper"><Policy /></div>
        <Console />
        <div className="paper border-t border-line"><Lifecycle /><Proof /></div>
        <Passport />
      </main>
      <Footer />
    </>
  );
}
