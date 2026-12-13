package v1

import (
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/facades"
	"goravel/app/http/middleware"
	"goravel/app/http/responses"
	"goravel/app/models"
	"goravel/app/services"
)

var adminEmailRegex = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)

type AdminUserController struct {
	authSvc *services.AuthService
}

func NewAdminUserController() *AdminUserController {
	return &AdminUserController{
		authSvc: services.NewAuthService(),
	}
}

func (c *AdminUserController) ListUsers(ctx contractshttp.Context) contractshttp.Response {
	q := strings.ToLower(strings.TrimSpace(ctx.Request().Query("q", "")))
	status := strings.ToLower(strings.TrimSpace(ctx.Request().Query("status", "all")))
	page, _ := strconv.Atoi(ctx.Request().Query("page", "1"))
	if page < 1 {
		page = 1
	}
	perPage, _ := strconv.Atoi(ctx.Request().Query("per_page", "20"))
	if perPage < 1 || perPage > 100 {
		perPage = 20
	}

	query := facades.Orm().Query().Model(&models.User{})
	if q != "" {
		like := "%" + q + "%"
		query = query.Where("(LOWER(name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(target_instansi) LIKE ?)", like, like, like)
	}
	switch status {
	case "active":
		query = query.Where("is_active = ?", true)
	case "inactive":
		query = query.Where("is_active = ?", false)
	}

	total, err := query.Count()
	if err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal menghitung daftar pengguna", nil)
	}

	var users []models.User
	if err := query.Order("id DESC").Offset((page - 1) * perPage).Limit(perPage).Find(&users); err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat daftar pengguna", nil)
	}

	serialized := make([]map[string]any, 0, len(users))
	for i := range users {
		serialized = append(serialized, serializeUser(&users[i]))
	}

	totalUsers, _ := facades.Orm().Query().Model(&models.User{}).Count()
	activeUsers, _ := facades.Orm().Query().Model(&models.User{}).Where("is_active = ?", true).Count()
	inactiveUsers, _ := facades.Orm().Query().Model(&models.User{}).Where("is_active = ?", false).Count()
	adminUsers, _ := facades.Orm().Query().Model(&models.User{}).Where("role = ?", "admin").Count()

	return responses.Success(ctx, http.StatusOK, map[string]any{
		"users":    serialized,
		"total":    total,
		"page":     page,
		"per_page": perPage,
		"stats": map[string]any{
			"total_users":    totalUsers,
			"active_users":   activeUsers,
			"inactive_users": inactiveUsers,
			"admin_users":    adminUsers,
		},
	})
}

func (c *AdminUserController) UpdateUserStatus(ctx contractshttp.Context) contractshttp.Response {
	admin := middleware.CurrentUser(ctx)
	if admin == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	id, err := strconv.ParseUint(ctx.Request().Route("id"), 10, 64)
	if err != nil || id == 0 {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_ID", "ID pengguna tidak valid", nil)
	}

	var in struct {
		IsActive *bool `json:"is_active"`
	}
	if err := ctx.Request().Bind(&in); err != nil || in.IsActive == nil {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Field is_active wajib diisi", nil)
	}

	if uint(id) == admin.ID && !*in.IsActive {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "SELF_ACTION_FORBIDDEN", "Anda tidak dapat menonaktifkan akun Anda sendiri", nil)
	}

	var target models.User
	if err := facades.Orm().Query().Where("id = ?", id).First(&target); err != nil || target.ID == 0 {
		return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", "Pengguna tidak ditemukan", nil)
	}

	updates := map[string]any{
		"is_active":  *in.IsActive,
		"updated_at": time.Now(),
	}
	if !*in.IsActive {
		updates["active_token_hash"] = ""
	}
	if _, err := facades.Orm().Query().Model(&models.User{}).Where("id = ?", target.ID).Update(updates); err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memperbarui status pengguna", nil)
	}
	target.IsActive = *in.IsActive

	return responses.Success(ctx, http.StatusOK, serializeUser(&target))
}

func (c *AdminUserController) UpdateUserRole(ctx contractshttp.Context) contractshttp.Response {
	admin := middleware.CurrentUser(ctx)
	if admin == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	id, err := strconv.ParseUint(ctx.Request().Route("id"), 10, 64)
	if err != nil || id == 0 {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_ID", "ID pengguna tidak valid", nil)
	}

	var in struct {
		Role string `json:"role"`
	}
	if err := ctx.Request().Bind(&in); err != nil {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_JSON", "Format JSON tidak valid", nil)
	}
	role := strings.ToLower(strings.TrimSpace(in.Role))
	if role != "user" && role != "admin" {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Role harus bernilai user atau admin", nil)
	}

	if uint(id) == admin.ID && role != "admin" {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "SELF_ACTION_FORBIDDEN", "Anda tidak dapat menurunkan role akun Anda sendiri", nil)
	}

	var target models.User
	if err := facades.Orm().Query().Where("id = ?", id).First(&target); err != nil || target.ID == 0 {
		return responses.Error(ctx, http.StatusNotFound, "NOT_FOUND", "Pengguna tidak ditemukan", nil)
	}

	if _, err := facades.Orm().Query().Model(&models.User{}).Where("id = ?", target.ID).Update(map[string]any{
		"role":       role,
		"updated_at": time.Now(),
	}); err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memperbarui role pengguna", nil)
	}
	target.Role = role

	return responses.Success(ctx, http.StatusOK, serializeUser(&target))
}

func (c *AdminUserController) GetRegistrationSettings(ctx contractshttp.Context) contractshttp.Response {
	var allowed []models.AllowedEmail
	if err := facades.Orm().Query().Order("id DESC").Find(&allowed); err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memuat daftar email diizinkan", nil)
	}

	return responses.Success(ctx, http.StatusOK, map[string]any{
		"registration_mode": c.authSvc.GetRegistrationMode(),
		"allowed_emails":    allowed,
	})
}

func (c *AdminUserController) UpdateRegistrationMode(ctx contractshttp.Context) contractshttp.Response {
	var in struct {
		RegistrationMode string `json:"registration_mode"`
	}
	if err := ctx.Request().Bind(&in); err != nil {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_JSON", "Format JSON tidak valid", nil)
	}
	mode := strings.ToLower(strings.TrimSpace(in.RegistrationMode))
	if mode != "open" && mode != "allowlist" {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "registration_mode harus bernilai open atau allowlist", nil)
	}

	now := time.Now()
	var existing models.AppSetting
	findErr := facades.Orm().Query().Where("key = ?", "registration_mode").First(&existing)
	if findErr != nil || existing.Key == "" {
		if cErr := facades.Orm().Query().Create(&models.AppSetting{
			Key:       "registration_mode",
			Value:     mode,
			UpdatedAt: &now,
		}); cErr != nil {
			return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal menyimpan pengaturan pendaftaran", nil)
		}
	} else {
		if _, uErr := facades.Orm().Query().Model(&models.AppSetting{}).Where("key = ?", "registration_mode").Update(map[string]any{
			"value":      mode,
			"updated_at": now,
		}); uErr != nil {
			return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal memperbarui pengaturan pendaftaran", nil)
		}
	}

	return responses.Success(ctx, http.StatusOK, map[string]any{
		"registration_mode": mode,
	})
}

func (c *AdminUserController) AddAllowedEmails(ctx contractshttp.Context) contractshttp.Response {
	admin := middleware.CurrentUser(ctx)
	if admin == nil {
		return responses.Error(ctx, http.StatusUnauthorized, "UNAUTHORIZED", "Tidak terautentikasi", nil)
	}

	var in struct {
		Email  string   `json:"email"`
		Emails []string `json:"emails"`
		Raw    string   `json:"raw"`
		Note   string   `json:"note"`
	}
	if err := ctx.Request().Bind(&in); err != nil {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_JSON", "Format JSON tidak valid", nil)
	}

	candidates := make([]string, 0, len(in.Emails)+4)
	if strings.TrimSpace(in.Email) != "" {
		candidates = append(candidates, in.Email)
	}
	candidates = append(candidates, in.Emails...)
	if strings.TrimSpace(in.Raw) != "" {
		parts := strings.FieldsFunc(in.Raw, func(r rune) bool {
			return r == '\n' || r == '\r' || r == ',' || r == ';' || r == ' ' || r == '\t'
		})
		candidates = append(candidates, parts...)
	}

	seen := make(map[string]struct{}, len(candidates))
	validEmails := make([]string, 0, len(candidates))
	for _, raw := range candidates {
		em := strings.ToLower(strings.TrimSpace(raw))
		if em == "" {
			continue
		}
		if !adminEmailRegex.MatchString(em) {
			return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Format email tidak valid: "+em, nil)
		}
		if _, ok := seen[em]; !ok {
			seen[em] = struct{}{}
			validEmails = append(validEmails, em)
		}
	}
	if len(validEmails) == 0 {
		return responses.Error(ctx, http.StatusUnprocessableEntity, "VALIDATION_ERROR", "Minimal satu email valid wajib diisi", nil)
	}

	note := strings.TrimSpace(in.Note)
	if len(note) > 255 {
		note = note[:255]
	}

	added := 0
	now := time.Now()
	adminID := admin.ID
	for _, em := range validEmails {
		exists, _ := facades.Orm().Query().Model(&models.AllowedEmail{}).Where("email = ?", em).Exists()
		if exists {
			continue
		}
		entry := models.AllowedEmail{
			Email:     em,
			Note:      note,
			CreatedBy: &adminID,
			CreatedAt: now,
		}
		if err := facades.Orm().Query().Create(&entry); err == nil {
			added++
		}
	}

	var allowed []models.AllowedEmail
	_ = facades.Orm().Query().Order("id DESC").Find(&allowed)

	return responses.Success(ctx, http.StatusCreated, map[string]any{
		"added":          added,
		"allowed_emails": allowed,
	})
}

func (c *AdminUserController) DeleteAllowedEmail(ctx contractshttp.Context) contractshttp.Response {
	id, err := strconv.ParseUint(ctx.Request().Route("id"), 10, 64)
	if err != nil || id == 0 {
		return responses.Error(ctx, http.StatusBadRequest, "INVALID_ID", "ID tidak valid", nil)
	}

	if _, err := facades.Orm().Query().Where("id = ?", id).Delete(&models.AllowedEmail{}); err != nil {
		return responses.Error(ctx, http.StatusInternalServerError, "INTERNAL_ERROR", "Gagal menghapus email dari daftar izin", nil)
	}

	return responses.Success(ctx, http.StatusOK, map[string]any{
		"deleted": true,
	})
}
