import { Nav } from "@/components/sections/Nav";
import { Story } from "@/components/story/Story";
import { Features } from "@/components/sections/Features";
import { Contact } from "@/components/sections/Contact";
import { Footer } from "@/components/sections/Footer";

export default function Home() {
  return (
    <>
      <Nav />
      <main id="main">
        <Story />
        <Features />
        <Contact />
      </main>
      <Footer />
    </>
  );
}
