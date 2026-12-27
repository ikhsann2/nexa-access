import { Footer, Header } from "@/components/site";
export default function Layout({ children }: { children: React.ReactNode }) {
  return <><a href="#isi" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:p-4">Langsung ke isi</a><Header /><main id="isi">{children}</main><Footer /></>;
}
