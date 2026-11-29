import Link from "next/link";

export default function Home() {
  return (
    <>
      <header className="border-b border-[#d5e4df] bg-[#fbfdfc]">
        <nav aria-label="Main navigation" className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <Link href="/" className="text-xl font-bold">CaseRoute</Link>
          <div className="flex items-center gap-4 text-sm font-semibold">
            <Link className="underline-offset-4 hover:underline" href="/login">Sign in</Link>
            <Link className="rounded-lg bg-[#084f46] px-4 py-2 text-white" href="/signup">Create account</Link>
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-14 md:py-24">
        <section className="rounded-2xl bg-[#083d36] px-7 py-12 text-white md:px-14 md:py-20">
          <h1 className="max-w-xl text-3xl font-semibold tracking-tight md:text-5xl">A workspace for your legal case</h1>
          <p className="mt-5 max-w-lg text-[#d6eee5]">Submit a case, keep your documents together, and communicate with your assigned lawyer as your case progresses.</p>
          <Link className="mt-7 inline-block rounded-lg bg-[#e0efe8] px-5 py-3 font-semibold text-[#084f46]" href="/signup">Get started</Link>
        </section>
      </main>
    </>
  );
}
