import { clinic } from "../clinic";

export default function Home() {
  return <main className="mx-auto max-w-xl p-8">
    <p className="rounded-lg bg-amber-100 p-3 font-semibold">Staging only. Never submit real patient information.</p>
    <h1 className="mt-6 text-3xl font-semibold">{clinic.name}</h1>
    <p>{clinic.hours}</p>
  </main>;
}
