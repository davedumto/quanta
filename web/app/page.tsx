import { Footer } from "@/components/site/footer";
import { Hero } from "@/components/site/hero";
import { Nav } from "@/components/site/nav";
import { Proof } from "@/components/site/proof";
import { Threat } from "@/components/site/threat";
import { Vault } from "@/components/site/vault";

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Nav />
      <main id="main" tabIndex={-1} className="outline-none">
        <Hero />
        <Threat />
        <Vault />
        <Proof />
      </main>
      <Footer />
    </>
  );
}
