import { Console } from "@/components/site/console";
import { Footer } from "@/components/site/footer";
import { Hero } from "@/components/site/hero";
import { Lifecycle } from "@/components/site/lifecycle";
import { Nav } from "@/components/site/nav";
import { PhotoBand } from "@/components/site/photo-band";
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
        <PhotoBand />
        <Threat />
        <Policy />
        <Console />
        <Lifecycle />
        <Proof />
        <Passport />
      </main>
      <Footer />
    </>
  );
}
