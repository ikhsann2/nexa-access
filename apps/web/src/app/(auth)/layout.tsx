import Link from "next/link";
import { Logo } from "@/components/logo";
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex min-h-screen max-w-lg flex-col px-5 py-6"><Link href="/" className="mb-12 self-start py-2"><Logo /></Link><main className="flex-1 pb-12">{children}</main><p className="text-muted"><Link href="/privasi" className="underline">Privasi</Link> dan <Link href="/ketentuan" className="underline">Ketentuan</Link></p></div>;
}
