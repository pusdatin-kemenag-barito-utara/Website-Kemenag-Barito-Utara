package handlers

import (
	"kemenag-backend/internal/middleware"

	"github.com/gofiber/fiber/v3"
)

// RegisterRoutes mendaftarkan seluruh endpoint aktif backend microservice.
func RegisterRoutes(app fiber.Router) {
	api := app.Group("/api")

	// ── Chat AI Multi-Model Streaming (Gemini, Groq, Mistral, OpenRouter) ──
	api.Post("/chat", middleware.ChatRateLimit(), ChatHandler)
	api.Get("/chat/tools", ChatToolsHandler)

	// Rate limiters untuk endpoint publik yang menulis ke DB/cache
	cacheBustRL := middleware.RateLimit(middleware.RateLimitOpts{Key: "cachebust:{ip}", Limit: 10, WindowMs: 60_000})
	trackRL := middleware.RateLimit(middleware.RateLimitOpts{Key: "track:{ip}", Limit: 40, WindowMs: 60_000})

	// ── Health & Diagnostics ─────────────────────────────────
	api.Get("/health", HealthHandler)
	api.Get("/portal", PortalHandler)
	api.Get("/maintenance-status", MaintenanceStatusHandler)
	api.Get("/cache-version", CacheVersionHandler)
	api.Post("/cache-bust", cacheBustRL, CacheBustHandler)

	// ── Auth Security Verification ───────────────────────────
	api.Post("/auth/verify-turnstile", trackRL, VerifyTurnstileHandler)

	// ── Pencarian Cepat Publik (PocketBase Engine) ───────────
	api.Get("/search", SearchHandler)

	// ── Struktur & Seksi Organisasi ──────────────────────────
	api.Get("/seksi", SeksiPublicHandler)
	api.Get("/seksi/:slug", SeksiDetailPublicHandler)

	// ── Halaman Statis ───────────────────────────────────────
	api.Get("/static-pages", StaticPagesHandler)

	// ── Visitor Tracking (In-Memory / Redis) ─────────────────
	api.Get("/visitors", VisitorStatsHandler)
	api.Post("/visitors", trackRL, VisitorIncrementHandler)

	// ── Berita Views & Reactions ─────────────────────────────
	api.Post("/berita/:slug/view", trackRL, BeritaViewIncrementHandler)
	api.Post("/berita/:slug/reaction", trackRL, BeritaReactionHandler)

	// ── YouTube Videos & Infografis ──────────────────────────
	api.Get("/youtube", YoutubePublicHandler)
	api.Get("/homepage-slides", HomepageSlidesPublicHandler)

	// ── PMPZI / Zona Integritas ──────────────────────────────
	api.Get("/pmpzi/dokumen", PmpziDokumenPublicHandler)
	api.Get("/pmpzi/berita", PmpziBeritaPublicHandler)
	api.Get("/pmpzi/video", PmpziVideoPublicHandler)
	api.Post("/pmpzi/dokumen/:id/track", trackRL, PmpziDokumenTrackHandler)
	api.Post("/pmpzi/berita/:id/view", trackRL, PmpziBeritaViewHandler)
	api.Post("/pmpzi/video/:id/view", trackRL, PmpziVideoViewHandler)

	// ── Pengaturan Situs & Identitas ─────────────────────────
	api.Get("/settings", SettingsHandler)

	// ── Media & Image Proxy ──────────────────────────────────
	api.Get("/image-proxy", ImageProxyHandler)
	api.Get("/storage/media/*", StorageMediaHandler)
}
