import { getJobs } from "@/lib/csv";
import { JobList } from "@/components/job-list";
import { PostJobModal } from "@/components/post-job-modal";
import { PageShell } from "@/components/page-shell";
import { gradientHeadingClassName } from "@/components/gradient-heading";

export default async function Home() {
  const jobs = await getJobs();

  return (
    <PageShell>
      {/* Hero Section */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-8">
        <div className="text-center mb-6 flex flex-col gap-4">
          <h1 className={`text-5xl sm:text-6xl font-bold tracking-tight ${gradientHeadingClassName} animate-fade-in`}>
            Open Source Jobs
          </h1>
          <p className="text-xl text-zinc-600 dark:text-zinc-400 max-w-2xl mx-auto animate-fade-in">
            List of Open Source projects offering jobs.
          </p>

          <div className="flex justify-center">
            <PostJobModal />
          </div>
        </div>
      </div>

      <main className="max-w-5xl mx-auto pb-20 px-4 sm:px-6 lg:px-8">
        <JobList jobs={jobs} />
      </main>
    </PageShell>
  );
}
