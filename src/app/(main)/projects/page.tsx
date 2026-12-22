import { projects } from "@/lib/portfolio-data";

export default function ProjectsPage() {
  return (
    <section className="min-h-screen px-4 py-20 sm:px-8">
      <h2 className="mb-6 text-4xl leading-none">Projects</h2>
      <ul className="divide-y border-y">
        {projects.map((project) => (
          <li key={project.title} className="py-4">
            <p className="text-xl">{project.title}</p>
            <p className="text-xs uppercase">
              {project.status} · {project.year}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
