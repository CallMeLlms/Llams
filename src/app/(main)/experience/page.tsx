import { experienceMock } from "@/lib/portfolio-data";

export default function ExperiencePage() {
  return (
    <section className="min-h-screen px-4 py-20 sm:px-8">
      <h2 className="mb-6 text-4xl leading-none">Experience</h2>
      <ul className="divide-y border-y">
        {experienceMock.map(({ role, org, period }) => (
          <li key={role} className="py-4">
            <p className="text-xl">{role}</p>
            <p className="text-xs uppercase">
              {org} · {period}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
