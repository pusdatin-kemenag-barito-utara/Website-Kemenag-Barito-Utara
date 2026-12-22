"use client";

import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  CheckCircle2,
  FileText,
  Eye,
  Download,
  Users,
  Workflow,
  UserCheck,
  BarChart3,
  Target,
  Award,
  Layers,
} from "lucide-react";
import Providers from "@/components/layout/Providers";
import Header from "@/components/layout/Header/Header";
import Footer from "@/components/layout/Footer/Footer";
import PageBanner from "@/components/common/PageBanner";
import PdfViewerModal from "@/components/common/PdfViewerModal";
import { getPocketBase } from "@/lib/pocketbase/client";
import { resolvePmpziDokumen, formatFileSize } from "@/lib/pmpzi";
import { usePmpziRealtime } from "@/hooks/usePmpziRealtime";

const SIX_AREAS = [
  {
    number: "01",
    title: "Manajemen Perubahan",
    subtitle: "Change Management",
    description:
      "Pembentukan tim, penyusunan rencana kerja, serta penguatan budaya kerja berintegritas seluruh aparatur menuju Zona Integritas WBK/WBBM.",
    targets: [
      "Pembentukan Tim Kerja Pembangunan ZI yang solid",
      "Dokumen Rencana Kerja Pembangunan ZI",
      "Monitoring & evaluasi pembangunan ZI berkala",
      "Perubahan pola pikir & budaya kerja berintegritas (5S)",
    ],
    icon: Users,
    color: "from-emerald-600 to-teal-600",
    bgColor: "bg-emerald-50 dark:bg-emerald-950/30",
    borderColor: "border-emerald-200 dark:border-emerald-800/50",
    badgeColor: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300",
  },
  {
    number: "02",
    title: "Penataan Tatalaksana",
    subtitle: "Business Process & Digital Service",
    description:
      "Penyempurnaan SOP, pemetaan proses bisnis, keterbukaan informasi publik, serta akselerasi layanan digital (PTSP SI ATAK).",
    targets: [
      "Penyusunan & penetapan SOP layanan publik",
      "Pemetaan dan efisiensi proses bisnis",
      "Penerapan layanan digital & E-Government (SI ATAK)",
      "Keterbukaan informasi publik (PPID)",
    ],
    icon: Workflow,
    color: "from-indigo-600 to-purple-600",
    bgColor: "bg-indigo-50 dark:bg-indigo-950/30",
    borderColor: "border-indigo-200 dark:border-indigo-800/50",
    badgeColor: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-300",
  },
  {
    number: "03",
    title: "Penataan SDM",
    subtitle: "HR Management System",
    description:
      "Pengelolaan kebutuhan pegawai, pengembangan kompetensi/pelatihan, penegakan disiplin, serta penataan pola karier ASN yang objektif.",
    targets: [
      "Perencanaan kebutuhan pegawai berbasis Anjab ABK",
      "Pelatihan & pengembangan kompetensi berbasis kinerja",
      "Penegakan disiplin & kode etik ASN Kemenag",
      "Pola mutasi internal & pengembangan karier",
    ],
    icon: UserCheck,
    color: "from-purple-600 to-pink-600",
    bgColor: "bg-purple-50 dark:bg-purple-950/30",
    borderColor: "border-purple-200 dark:border-purple-800/50",
    badgeColor: "bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-300",
  },
  {
    number: "04",
    title: "Penguatan Akuntabilitas",
    subtitle: "Performance Accountability",
    description:
      "Penguatan peran dan keterlibatan pimpinan dalam penetapan target kinerja terukur serta pelaporan akuntabilitas instansi (SAKIP/LAKIP).",
    targets: [
      "Keterlibatan aktif pimpinan dalam perencanaan kinerja",
      "Penetapan target kinerja & perjanjian kinerja",
      "Pengelolaan data kinerja yang terukur dan valid",
      "Pelaporan SAKIP/LAKIP berkala dan akuntabel",
    ],
    icon: BarChart3,
    color: "from-amber-600 to-orange-600",
    bgColor: "bg-amber-50 dark:bg-amber-950/30",
    borderColor: "border-amber-200 dark:border-amber-800/50",
    badgeColor: "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300",
  },
  {
    number: "05",
    title: "Penguatan Pengawasan",
    subtitle: "Supervision & Anti-Corruption",
    description:
      "Pengendalian gratifikasi, penerapan sistem pengendalian intern pemerintah (SPIP), serta pengelolaan pengaduan masyarakat yang responsif.",
    targets: [
      "Public campaign anti-gratifikasi & tolak pungli",
      "Penguatan Sistem Pengendalian Intern Pemerintah (SPIP)",
      "Penanganan benturan kepentingan (Conflict of Interest)",
      "Pengelolaan pengaduan (WBS & SP4N-LAPOR!)",
    ],
    icon: Eye,
    color: "from-rose-600 to-red-600",
    bgColor: "bg-rose-50 dark:bg-rose-950/30",
    borderColor: "border-rose-200 dark:border-rose-800/50",
    badgeColor: "bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300",
  },
  {
    number: "06",
    title: "Pelayanan Publik",
    subtitle: "Public Service Quality",
    description:
      "Peningkatan kualitas standar layanan, pengembangan inovasi pelayanan keagamaan, serta pelaksanaan survei kepuasan masyarakat berkala.",
    targets: [
      "Penetapan Maklumat & Standar Pelayanan Publik",
      "Pengembangan inovasi layanan publik terpadu",
      "Penerapan Budaya Kerja 5S & Motto HAPAKAT",
      "Survei Kepuasan Masyarakat (SKM) secara berkala",
    ],
    icon: Award,
    color: "from-emerald-600 to-cyan-600",
    bgColor: "bg-emerald-50 dark:bg-emerald-950/30",
    borderColor: "border-emerald-200 dark:border-emerald-800/50",
    badgeColor: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300",
  },
];

const TARGET_RESULTS = [
  {
    title: "Birokrasi yang Bersih dan Akuntabel",
    desc: "Bebas dari praktik Korupsi, Kolusi, dan Nepotisme (KKN) dengan tingkat akuntabilitas kinerja tinggi.",
  },
  {
    title: "Birokrasi yang Efektif dan Efisien",
    desc: "Proses bisnis cepat, berbasis E-Government, hemat anggaran, serta berorientasi pada pencapaian hasil.",
  },
  {
    title: "Pelayanan Publik yang Berkualitas",
    desc: "Layanan keagamaan yang mudah, transparan, cepat, berkeadilan, dan memuaskan seluruh lapisan masyarakat.",
  },
];

function trackDokumen(id, action) {
  if (!id) return;
  fetch(`/api/pmpzi/dokumen/${encodeURIComponent(id)}/track`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
    keepalive: true,
  }).catch(() => {});
}

export default function AreaPerubahanZiShell({ initialDocuments = [] }) {
  const [activePdf, setActivePdf] = useState(null);
  const [pdfDocuments, setPdfDocuments] = useState(() =>
    Array.isArray(initialDocuments) ? initialDocuments : []
  );
  const [loadingDocs, setLoadingDocs] = useState(
    () => !(Array.isArray(initialDocuments) && initialDocuments.length > 0)
  );

  const loadDocuments = React.useCallback(async () => {
    try {
      const pb = getPocketBase();
      const records = await pb.collection("pmpzi_dokumen").getFullList({
        filter: "is_published = true",
        sort: "sort_order,-created",
        requestKey: null,
      });
      const resolved = (records || []).map(resolvePmpziDokumen).filter(Boolean);
      setPdfDocuments(resolved);
    } catch (err) {
      console.error("[PMPZI] Gagal memuat dokumen ZI:", err);
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    if (Array.isArray(initialDocuments) && initialDocuments.length > 0) return;
    loadDocuments();
  }, [initialDocuments, loadDocuments]);

  usePmpziRealtime("pmpzi_dokumen", loadDocuments);

  const handleOpenPdf = (doc) => {
    setActivePdf(doc);
    trackDokumen(doc?.id, "view");
  };

  return (
    <Providers>
      <Header />
      <main id="konten-utama" className="min-h-screen pt-24 sm:pt-28 md:pt-32 lg:pt-36 xl:pt-40">
        <main className="min-h-screen bg-slate-50 transition-colors dark:bg-slate-950">
          <PageBanner
            title="6 Area Perubahan Zona Integritas"
            description="Kerangka kerja utama Pembangunan Zona Integritas (ZI) menuju Wilayah Bebas dari Korupsi (WBK) & Wilayah Birokrasi Bersih dan Melayani (WBBM) Kankemenag Kab. Barito Utara."
            breadcrumb={[
              { label: "Beranda", href: "/beranda" },
              { label: "Zona Integritas", href: "/zona-integritas/area-perubahan-zi" },
              { label: "6 Area Perubahan ZI" },
            ]}
          />

          <section className="relative w-full px-6 py-8 sm:px-10 sm:py-12 lg:px-16 xl:px-20">
            <div className="w-full space-y-12">
              {/* Header Banner */}
              <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-md dark:border-slate-800 dark:bg-slate-900 sm:p-8">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                      <ShieldCheck className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
                        Pembangunan ZI WBK/WBBM
                      </p>
                      <h2 className="text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">
                        6 Area Perubahan Zona Integritas
                      </h2>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/60 bg-emerald-100/80 px-3.5 py-1.5 text-xs font-bold text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                    <Award className="h-4 w-4" />
                    <span>Menuju WBK / WBBM</span>
                  </span>
                </div>

                <p className="mt-4 text-xs leading-relaxed text-slate-600 dark:text-slate-400 sm:text-sm">
                  Pembangunan Zona Integritas (ZI) Kementerian Agama Kabupaten Barito Utara berfokus pada 6 Area Perubahan sebagai komponen pengungkit utama untuk mewujudkan birokrasi yang bersih, akuntabel, efektif, dan memberikan pelayanan publik yang berkualitas tinggi bagi masyarakat.
                </p>
              </div>

              {/* Target Hasil Utama Section */}
              <div className="rounded-3xl bg-slate-900 p-6 text-white shadow-xl dark:bg-slate-900/90 sm:p-8">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-400">
                  <Target className="h-4 w-4" />
                  <span>Target Sasaran Zona Integritas</span>
                </div>
                <h3 className="mt-2 text-xl font-black sm:text-2xl">
                  3 Sasaran Hasil Utama Pembangunan Zona Integritas
                </h3>

                <div className="mt-6 grid gap-5 md:grid-cols-3">
                  {TARGET_RESULTS.map((res, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-sm transition-all hover:bg-white/10"
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-xs font-bold text-emerald-400">
                        0{idx + 1}
                      </div>
                      <h4 className="mt-3 text-base font-bold text-white">{res.title}</h4>
                      <p className="mt-2 text-xs text-slate-300">{res.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 6 Area Perubahan Grid */}
              <div className="space-y-6">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="inline-flex items-center gap-2 rounded-full border border-teal-300/60 bg-teal-100/80 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-teal-800 dark:border-teal-800/50 dark:bg-teal-950/40 dark:text-teal-300">
                      <Layers className="h-3.5 w-3.5" />
                      <span>Komponen Pengungkit</span>
                    </div>
                    <h2 className="mt-2 text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">
                      Rincian 6 Area Perubahan ZI
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Pilar transformasi pelayanan keagamaan Kankemenag Kab. Barito Utara.
                  </p>
                </div>

                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {SIX_AREAS.map((area) => {
                    const IconComponent = area.icon;
                    return (
                      <div
                        key={area.number}
                        className={`group relative flex flex-col justify-between rounded-3xl border ${area.borderColor} ${area.bgColor} p-6 shadow-md transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <div className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${area.color} text-white shadow-md`}>
                              <IconComponent className="h-6 w-6" />
                            </div>
                            <span className={`rounded-full px-2.5 py-1 text-xs font-black ${area.badgeColor}`}>
                              Area {area.number}
                            </span>
                          </div>

                          <h3 className="mt-4 text-lg font-black text-slate-900 dark:text-slate-100">
                            {area.title}
                          </h3>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            {area.subtitle}
                          </p>

                          <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {area.description}
                          </p>

                          <div className="mt-4 border-t border-slate-200/60 pt-4 dark:border-slate-800">
                            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                              Target Capaian:
                            </p>
                            <ul className="space-y-1.5">
                              {area.targets.map((target, tIdx) => (
                                <li key={tIdx} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400">
                                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                  <span>{target}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section Dokumen SK ZI Terkait */}
              <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-md dark:border-slate-800 dark:bg-slate-900 sm:p-8">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-5 dark:border-slate-800">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                    <FileText className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
                      Dokumen Pendukung ZI
                    </p>
                    <h2 className="text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">
                      Surat Keputusan &amp; Pedoman Pendukung
                    </h2>
                  </div>
                </div>

                {loadingDocs ? (
                  <div className="mt-6 flex flex-wrap justify-center gap-4">
                    {[1, 2, 3].map((skeleton) => (
                      <div
                        key={skeleton}
                        className="h-40 w-full animate-pulse rounded-2xl border border-slate-100 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/40 sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)]"
                      />
                    ))}
                  </div>
                ) : pdfDocuments.length === 0 ? (
                  <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-10 text-center dark:border-slate-800 dark:bg-slate-800/30">
                    <FileText className="h-10 w-10 text-slate-300 dark:text-slate-600" />
                    <p className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-200">
                      Belum ada dokumen pendukung yang dipublikasikan
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Dokumen SK dan pedoman dapat diunggah melalui panel admin menu PMPZI &rarr; Dokumen &amp; SK ZI.
                    </p>
                  </div>
                ) : (
                  <div className="mt-6 flex flex-wrap justify-center gap-4">
                    {pdfDocuments.map((doc, index) => (
                      <div
                        key={doc.id || index}
                        className="flex w-full flex-col justify-between rounded-2xl border border-slate-100 bg-slate-50/70 p-5 transition-all hover:border-emerald-500/40 hover:bg-emerald-50/40 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800 sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)]"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                              {doc.number || doc.document_number || "Dokumen ZI"}
                            </span>
                            {doc.file_size > 0 && (
                              <span className="text-[10px] font-semibold text-slate-400">
                                {formatFileSize(doc.file_size)}
                              </span>
                            )}
                          </div>
                          <h4 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                            {doc.title}
                          </h4>
                          {doc.description && (
                            <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                              {doc.description}
                            </p>
                          )}
                        </div>

                        <div className="mt-4 flex items-center gap-2">
                          <button
                            onClick={() => handleOpenPdf(doc)}
                            disabled={!doc.fileUrl}
                            className="group/btn flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition-all hover:bg-emerald-500 disabled:opacity-50"
                          >
                            <Eye className="h-3.5 w-3.5 transition-transform group-hover/btn:scale-110" />
                            <span>Lihat PDF</span>
                          </button>
                          {doc.fileUrl && (
                            <a
                              href={doc.fileUrl}
                              download
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => trackDokumen(doc?.id, "download")}
                              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-700 dark:text-slate-200"
                              title="Unduh PDF"
                            >
                              <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Floating PDF.js Modal */}
          <PdfViewerModal
            isOpen={!!activePdf}
            onClose={() => setActivePdf(null)}
            fileUrl={activePdf?.fileUrl}
            title={activePdf?.title}
            subtitle={activePdf?.number ? `${activePdf.number} • Dokumen Resmi ZI` : "Dokumen Resmi ZI"}
          />
        </main>
      </main>
      <Footer />
    </Providers>
  );
}
