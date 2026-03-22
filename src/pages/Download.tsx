import { Download, ExternalLink, HardDriveDownload, LaptopMinimal, ShieldAlert } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingNavbar } from "@/components/marketing/MarketingNavbar";

const RELEASE_BASE_URL = "https://github.com/ricardotwumasi/dj_mentor/releases/latest/download";

const downloadCards = [
  {
    eyebrow: "macOS",
    title: "DJ Mentor for Mac",
    subtitle: "Apple Silicon build",
    href: `${RELEASE_BASE_URL}/DJ-Mentor-mac-arm64.dmg`,
    note: "Recommended for M-series MacBooks and iMacs.",
    icon: LaptopMinimal,
  },
  {
    eyebrow: "Windows",
    title: "DJ Mentor for Windows",
    subtitle: "x64 installer",
    href: `${RELEASE_BASE_URL}/DJ-Mentor-win-x64.exe`,
    note: "Recommended for standard Intel and AMD Windows laptops.",
    icon: HardDriveDownload,
  },
  {
    eyebrow: "macOS Intel",
    title: "DJ Mentor for Mac (Intel)",
    subtitle: "x86_64 build",
    href: `${RELEASE_BASE_URL}/DJ-Mentor-mac-x64.dmg`,
    note: "For Intel-based MacBooks and iMacs (pre-2020 models).",
    icon: LaptopMinimal,
  },
  {
    eyebrow: "Windows ARM",
    title: "DJ Mentor for Windows ARM",
    subtitle: "ARM64 installer",
    href: `${RELEASE_BASE_URL}/DJ-Mentor-win-arm64.exe`,
    note: "Optional build for Snapdragon and other Windows on ARM devices.",
    icon: Download,
  },
];

const installGuides = [
  {
    title: "Mac install",
    steps: [
      "Download the `.dmg`, open it, and drag `DJ Mentor.app` into Applications.",
      "If macOS blocks first launch, right-click the app and choose `Open`.",
      "Electron desktop mode is the recommended path for controller and MIDI demos.",
    ],
    warning: "Unsigned hackathon builds may trigger Gatekeeper. Use `Open Anyway` in Privacy & Security if needed.",
  },
  {
    title: "Windows install",
    steps: [
      "Download the `.exe` and run it directly.",
      "If SmartScreen appears, click `More info` and then `Run anyway`.",
      "Launch DJ Mentor from the Start menu and use the desktop app for controller workflows.",
    ],
    warning: "Unsigned hackathon installers may show a SmartScreen warning on first run.",
  },
];

const DownloadPage = () => {
  const navigate = useNavigate();

  return (
    <div className="marketing-theme min-h-screen">
      <MarketingNavbar
        items={[
          { label: "Downloads", scrollTo: "downloads-overview", active: true },
          { label: "Setup", scrollTo: "install-guide" },
          { label: "Home", to: "/" },
        ]}
      />

      <main className="marketing-container px-4 pb-20 pt-36 sm:px-6 sm:pb-24 sm:pt-44">
        <section className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.72fr)] lg:items-end">
          <div className="space-y-6">
            <div className="inline-flex rounded-full bg-white px-4 py-2 text-[0.72rem] font-semibold uppercase tracking-[0.28em] text-[#5e5e5e] shadow-[0_20px_40px_rgba(0,0,0,0.04)]">
              Download DJ Mentor
            </div>
            <h1 className="marketing-display max-w-4xl text-5xl font-extrabold leading-[1.02] text-black sm:text-6xl xl:text-[4.5rem]">
              Pick your desktop build and install DJ Mentor in one click.
            </h1>
            <p className="max-w-2xl text-lg leading-8 text-[#474747] sm:text-xl">
              These downloads package the existing Electron app so judges can launch the MIDI-friendly
              desktop version directly instead of relying on the browser.
            </p>
          </div>

          <aside className="rounded-[2rem] bg-[#f3f3f4] p-8">
            <div className="text-xs font-semibold uppercase tracking-[0.3em] text-[#5e5e5e]">
              Why download the desktop app
            </div>
            <div className="mt-5 space-y-4 text-base leading-7 text-[#1a1c1c]">
              <p>Electron is the recommended runtime for hardware controller and MIDI demos.</p>
              <p>The live DJ session remains the same app; this page only packages and delivers it.</p>
              <p>Need the in-browser version too? You can still launch the session directly.</p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/session")}
              className="marketing-signature mt-8 rounded-full px-6 py-3 text-sm font-semibold tracking-tight"
            >
              Open Browser Session
            </button>
          </aside>
        </section>

        <section id="downloads-overview" className="mt-16 grid gap-6 lg:grid-cols-4">
          {downloadCards.map(({ eyebrow, title, subtitle, href, note, icon: Icon }) => (
            <article key={title} className="marketing-card rounded-[2rem] p-8 sm:p-10">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f3f3f4] text-black">
                <Icon className="h-6 w-6" />
              </div>
              <div className="mt-6 text-xs font-semibold uppercase tracking-[0.28em] text-[#5e5e5e]">
                {eyebrow}
              </div>
              <h2 className="marketing-display mt-4 text-3xl font-extrabold tracking-tight text-black">
                {title}
              </h2>
              <p className="mt-2 text-sm font-semibold uppercase tracking-[0.24em] text-[#777777]">
                {subtitle}
              </p>
              <p className="mt-5 text-base leading-7 text-[#474747]">{note}</p>
              <a
                href={href}
                rel="noreferrer noopener"
                className="marketing-signature mt-8 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold tracking-tight"
              >
                Download
                <Download className="h-4 w-4" />
              </a>
            </article>
          ))}
        </section>

        <section id="install-guide" className="mt-16 rounded-[2rem] bg-[#f3f3f4] p-6 sm:mt-20 sm:p-8 lg:p-10">
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-[0.3em] text-[#5e5e5e]">
              Install Guide
            </div>
            <h2 className="marketing-display text-3xl font-extrabold tracking-tight text-black sm:text-4xl">
              Simple setup notes for hackathon judges and first-time users.
            </h2>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            {installGuides.map((guide) => (
              <article key={guide.title} className="marketing-card rounded-[1.75rem] p-6 sm:p-8">
                <div className="text-xl font-semibold text-black">{guide.title}</div>
                <div className="mt-5 space-y-3">
                  {guide.steps.map((step) => (
                    <div key={step} className="flex items-start gap-3">
                      <div className="mt-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#f3f3f4] text-[0.7rem] font-semibold text-black">
                        {guide.steps.indexOf(step) + 1}
                      </div>
                      <p className="text-sm leading-7 text-[#1a1c1c]">{step}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-6 flex gap-3 rounded-[1.25rem] bg-[#fff4e5] p-4 text-sm leading-6 text-[#7a4f01]">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{guide.warning}</span>
                </div>
              </article>
            ))}
          </div>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href={`${RELEASE_BASE_URL}/DJ-Mentor-mac-arm64.dmg`}
              rel="noreferrer noopener"
              className="marketing-signature inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold tracking-tight"
            >
              Download for Mac
              <Download className="h-4 w-4" />
            </a>
            <a
              href={`${RELEASE_BASE_URL}/DJ-Mentor-win-x64.exe`}
              rel="noreferrer noopener"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-black shadow-[0_20px_40px_rgba(0,0,0,0.04)] transition-colors hover:bg-[#f8f8f8]"
            >
              Download for Windows
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </section>
      </main>

        <section className="mt-16 rounded-[2rem] bg-[#fef2f2] p-6 sm:mt-20 sm:p-8 lg:p-10">
          <div className="flex gap-4">
            <ShieldAlert className="mt-1 h-6 w-6 shrink-0 text-[#b91c1c]" />
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-[#b91c1c]">
                Important: Pre-release software
              </h2>
              <div className="space-y-3 text-sm leading-7 text-[#7f1d1d]">
                <p>
                  These builds are <strong>unsigned</strong> and intended for development, hackathon demos, and testing.
                  Your operating system will show security warnings on first launch.
                </p>
                <p>
                  <strong>We recommend scanning downloads with your antivirus software before running.</strong>{" "}
                  You can also upload the file to{" "}
                  <a
                    href="https://www.virustotal.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-semibold hover:text-[#991b1b]"
                  >
                    VirusTotal
                  </a>{" "}
                  for a multi-engine scan.
                </p>
                <p>
                  DJ Mentor is provided &ldquo;as is&rdquo; without warranty. AI coaching tips are generated by language
                  models and may be inaccurate. Users must supply their own audio files and comply with applicable
                  copyright laws.
                </p>
              </div>
            </div>
          </div>
        </section>

      <MarketingFooter />
    </div>
  );
};

export default DownloadPage;
