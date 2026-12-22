package handlers

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"kemenag-backend/internal/cache"
	"kemenag-backend/internal/config"
	"kemenag-backend/internal/db"
	"kemenag-backend/internal/response"

	"github.com/gofiber/fiber/v3"
)

var pbRecordIDRegex = regexp.MustCompile(`^[a-z0-9]{15}$`)

func isValidPBRecordID(id string) bool {
	return pbRecordIDRegex.MatchString(id)
}

func fetchPmpziCollection(ctx context.Context, collection, sortExpr, cacheKey string) ([]fiber.Map, bool, error) {
	pbURL := strings.TrimRight(config.Cfg.PocketBaseURL, "/")
	client := db.Client()

	filter := url.QueryEscape("(is_published=true)")
	reqURL := fmt.Sprintf("%s/api/collections/%s/records?filter=%s&sort=%s&perPage=100", pbURL, collection, filter, url.QueryEscape(sortExpr))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, reqURL, nil)
	if err != nil {
		return nil, false, err
	}

	resp, err := client.Do(req)
	var data struct {
		Items []fiber.Map `json:"items"`
	}
	if err == nil {
		defer resp.Body.Close()
		if resp.StatusCode == http.StatusOK && json.NewDecoder(resp.Body).Decode(&data) == nil {
			items := make([]fiber.Map, 0, len(data.Items))
			for _, item := range data.Items {
				id, _ := item["id"].(string)
				colID, _ := item["collectionId"].(string)
				if colID == "" {
					colID = collection
				}

				if collection == "pmpzi_dokumen" {
					if f, _ := item["document_file"].(string); f != "" {
						item["file_url"] = fmt.Sprintf("%s/api/files/%s/%s/%s", pbURL, colID, id, url.PathEscape(f))
					}
				}
				if collection == "pmpzi_berita" {
					if f, _ := item["cover_file"].(string); f != "" {
						item["cover_image"] = fmt.Sprintf("%s/api/files/%s/%s/%s", pbURL, colID, id, url.PathEscape(f))
					}
				}
				if collection == "pmpzi_video" {
					if f, _ := item["video_file"].(string); f != "" {
						item["video_url"] = fmt.Sprintf("%s/api/files/%s/%s/%s", pbURL, colID, id, url.PathEscape(f))
					}
					if f, _ := item["thumbnail_file"].(string); f != "" {
						item["thumbnail_url"] = fmt.Sprintf("%s/api/files/%s/%s/%s", pbURL, colID, id, url.PathEscape(f))
					}
				}
				items = append(items, item)
			}

			if b, errM := json.Marshal(items); errM == nil {
				_ = cache.Set(ctx, cacheKey, string(b), 24*time.Hour)
			}
			return items, false, nil
		}
	}

	// Stale fallback jika PocketBase sedang lambat / gangguan
	if cachedStr, errC := cache.Get(ctx, cacheKey); errC == nil && cachedStr != "" {
		var cachedItems []fiber.Map
		if json.Unmarshal([]byte(cachedStr), &cachedItems) == nil {
			return cachedItems, true, nil
		}
	}

	if err != nil {
		return nil, false, err
	}
	return nil, false, fmt.Errorf("gagal memuat koleksi %s dari PocketBase", collection)
}

// PmpziDokumenPublicHandler — GET /api/pmpzi/dokumen
func PmpziDokumenPublicHandler(c fiber.Ctx) error {
	ctx, cancel := context.WithTimeout(c.Context(), 8*time.Second)
	defer cancel()

	items, stale, err := fetchPmpziCollection(ctx, "pmpzi_dokumen", "sort_order,-created", "cache:pmpzi:dokumen")
	if err != nil {
		return response.Error(c, 502, "Gagal mengambil dokumen PMPZI dari PocketBase", "UPSTREAM_ERROR")
	}
	if stale {
		c.Set("X-Cache-Status", "STALE-FALLBACK")
		response.CDNCacheControl(c, 60, 60)
	} else {
		response.CDNCacheControl(c, 300, 600)
	}
	return c.JSON(fiber.Map{"items": items, "total": len(items)})
}

// PmpziBeritaPublicHandler — GET /api/pmpzi/berita
func PmpziBeritaPublicHandler(c fiber.Ctx) error {
	ctx, cancel := context.WithTimeout(c.Context(), 8*time.Second)
	defer cancel()

	items, stale, err := fetchPmpziCollection(ctx, "pmpzi_berita", "sort_order,-published_at", "cache:pmpzi:berita")
	if err != nil {
		return response.Error(c, 502, "Gagal mengambil berita PMPZI dari PocketBase", "UPSTREAM_ERROR")
	}
	if stale {
		c.Set("X-Cache-Status", "STALE-FALLBACK")
		response.CDNCacheControl(c, 60, 60)
	} else {
		response.CDNCacheControl(c, 300, 600)
	}
	return c.JSON(fiber.Map{"items": items, "total": len(items)})
}

// PmpziVideoPublicHandler — GET /api/pmpzi/video
func PmpziVideoPublicHandler(c fiber.Ctx) error {
	ctx, cancel := context.WithTimeout(c.Context(), 8*time.Second)
	defer cancel()

	items, stale, err := fetchPmpziCollection(ctx, "pmpzi_video", "sort_order,-published_at", "cache:pmpzi:video")
	if err != nil {
		return response.Error(c, 502, "Gagal mengambil video PMPZI dari PocketBase", "UPSTREAM_ERROR")
	}
	if stale {
		c.Set("X-Cache-Status", "STALE-FALLBACK")
		response.CDNCacheControl(c, 60, 60)
	} else {
		response.CDNCacheControl(c, 300, 600)
	}
	return c.JSON(fiber.Map{"items": items, "total": len(items)})
}

// PmpziDokumenTrackHandler — POST /api/pmpzi/dokumen/:id/track
func PmpziDokumenTrackHandler(c fiber.Ctx) error {
	ctx, cancel := context.WithTimeout(c.Context(), 8*time.Second)
	defer cancel()

	id := strings.TrimSpace(c.Params("id"))
	if !isValidPBRecordID(id) {
		return response.Error(c, 400, "Format ID dokumen tidak valid", "INVALID_ID")
	}

	var body struct {
		Action string `json:"action"` // "view" | "download"
	}
	_ = c.Bind().Body(&body)

	field := "view_count+"
	if strings.EqualFold(body.Action, "download") {
		field = "download_count+"
	}

	resBytes, err := db.PatchRecord(ctx, "pmpzi_dokumen", id, map[string]any{field: 1})
	if err != nil {
		return response.Error(c, 500, "Gagal memperbarui statistik dokumen ZI", "INTERNAL_ERROR")
	}

	var updated map[string]any
	_ = json.Unmarshal(resBytes, &updated)
	return response.OK(c, fiber.Map{
		"ok":             true,
		"id":             id,
		"view_count":     updated["view_count"],
		"download_count": updated["download_count"],
	})
}

// PmpziBeritaViewHandler — POST /api/pmpzi/berita/:id/view
func PmpziBeritaViewHandler(c fiber.Ctx) error {
	ctx, cancel := context.WithTimeout(c.Context(), 8*time.Second)
	defer cancel()

	id := strings.TrimSpace(c.Params("id"))
	if !isValidPBRecordID(id) {
		return response.Error(c, 400, "Format ID berita tidak valid", "INVALID_ID")
	}

	resBytes, err := db.PatchRecord(ctx, "pmpzi_berita", id, map[string]any{"views+": 1})
	if err != nil {
		return response.Error(c, 500, "Gagal memperbarui jumlah pembaca berita ZI", "INTERNAL_ERROR")
	}

	var updated map[string]any
	_ = json.Unmarshal(resBytes, &updated)
	return response.OK(c, fiber.Map{"ok": true, "id": id, "views": updated["views"]})
}

// PmpziVideoViewHandler — POST /api/pmpzi/video/:id/view
func PmpziVideoViewHandler(c fiber.Ctx) error {
	ctx, cancel := context.WithTimeout(c.Context(), 8*time.Second)
	defer cancel()

	id := strings.TrimSpace(c.Params("id"))
	if !isValidPBRecordID(id) {
		return response.Error(c, 400, "Format ID video tidak valid", "INVALID_ID")
	}

	resBytes, err := db.PatchRecord(ctx, "pmpzi_video", id, map[string]any{"views+": 1})
	if err != nil {
		return response.Error(c, 500, "Gagal memperbarui jumlah tayangan video ZI", "INTERNAL_ERROR")
	}

	var updated map[string]any
	_ = json.Unmarshal(resBytes, &updated)
	return response.OK(c, fiber.Map{"ok": true, "id": id, "views": updated["views"]})
}
