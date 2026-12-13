package services

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/facades"
	"goravel/app/models"
)

var (
	ErrEmailAlreadyTaken      = errors.New("email sudah terdaftar")
	ErrInvalidCredentials     = errors.New("email atau password salah")
	ErrValidationFailed       = errors.New("input tidak valid")
	ErrAccountDisabled        = errors.New("akun Anda dinonaktifkan oleh administrator")
	ErrRegistrationRestricted = errors.New("pendaftaran saat ini dibatasi hanya untuk email yang diizinkan")
	emailRegex                = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)
	phoneWARegex              = regexp.MustCompile(`^[0-9+]{8,20}$`)
	validEducationLevels      = map[string]bool{
		"SMA/SMK":  true,
		"D-III":    true,
		"D-IV/S-1": true,
		"S-2":      true,
		"S-3":      true,
	}
)

func NewUUIDv4() (string, error) {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	return fmt.Sprintf("%08x-%04x-%04x-%04x-%012x",
		b[0:4], b[4:6], b[6:8], b[8:10], b[10:16]), nil
}

type AuthService struct{}

func NewAuthService() *AuthService {
	return &AuthService{}
}

type RegisterInput struct {
	Name           string `json:"name"`
	Email          string `json:"email"`
	TargetInstansi string `json:"target_instansi"`
	Password       string `json:"password"`
}

type LoginInput struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type UpdateProfileInput struct {
	Name               *string `json:"name"`
	PhoneWA            *string `json:"phone_wa"`
	DomicileProvince   *string `json:"domicile_province"`
	DomicileCity       *string `json:"domicile_city"`
	EducationLevel     *string `json:"education_level"`
	AlmaMater          *string `json:"alma_mater"`
	StudyProgram       *string `json:"study_program"`
	GraduationYear     *int    `json:"graduation_year"`
	TargetInstansi     *string `json:"target_instansi"`
	TargetJabatan      *string `json:"target_jabatan"`
	CompleteOnboarding *bool   `json:"complete_onboarding"`
	IsNameMasked       *bool   `json:"is_name_masked"`
	CurrentPassword    string  `json:"current_password"`
	NewPassword        string  `json:"new_password"`
}

func (s *AuthService) Register(ctx contractshttp.Context, in RegisterInput) (*models.User, string, error) {
	name := strings.TrimSpace(in.Name)
	email := strings.ToLower(strings.TrimSpace(in.Email))
	if len(name) < 2 || len(name) > 150 {
		return nil, "", fmt.Errorf("%w: nama harus 2-150 karakter", ErrValidationFailed)
	}
	if !emailRegex.MatchString(email) {
		return nil, "", fmt.Errorf("%w: format email tidak valid", ErrValidationFailed)
	}
	if len(in.Password) < 6 {
		return nil, "", fmt.Errorf("%w: password minimal 6 karakter", ErrValidationFailed)
	}

	allowed, allowErr := s.IsEmailAllowedForRegistration(email)
	if allowErr != nil {
		return nil, "", allowErr
	}
	if !allowed {
		return nil, "", ErrRegistrationRestricted
	}

	exists, err := facades.Orm().Query().Model(&models.User{}).Where("email = ?", email).Exists()
	if err != nil {
		return nil, "", err
	}
	if exists {
		return nil, "", ErrEmailAlreadyTaken
	}

	hashed, err := facades.Hash().Make(in.Password)
	if err != nil {
		return nil, "", err
	}
	uid, err := NewUUIDv4()
	if err != nil {
		return nil, "", err
	}

	targetInstansi := strings.TrimSpace(in.TargetInstansi)
	if len(targetInstansi) > 150 {
		return nil, "", fmt.Errorf("%w: target instansi maksimal 150 karakter", ErrValidationFailed)
	}

	now := time.Now()
	user := models.User{
		UUID:           uid,
		Name:           name,
		Email:          email,
		PasswordHash:   hashed,
		Role:           "user",
		TargetInstansi: targetInstansi,
		IsActive:       true,
		IsNameMasked:   false,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if err := facades.Orm().Query().Create(&user); err != nil {
		return nil, "", err
	}

	token, err := facades.Auth(ctx).Login(&user)
	if err != nil {
		return nil, "", err
	}
	if err := s.UpdateActiveToken(user.ID, token); err != nil {
		return nil, "", err
	}
	return &user, token, nil
}

func (s *AuthService) Login(ctx contractshttp.Context, in LoginInput) (*models.User, string, error) {
	email := strings.ToLower(strings.TrimSpace(in.Email))
	if email == "" || in.Password == "" {
		return nil, "", ErrInvalidCredentials
	}

	var user models.User
	if err := facades.Orm().Query().Where("email = ?", email).First(&user); err != nil || user.ID == 0 {
		return nil, "", ErrInvalidCredentials
	}
	if !facades.Hash().Check(in.Password, user.PasswordHash) {
		return nil, "", ErrInvalidCredentials
	}
	if !user.IsActive {
		return nil, "", ErrAccountDisabled
	}

	token, err := facades.Auth(ctx).Login(&user)
	if err != nil {
		return nil, "", err
	}
	if err := s.UpdateActiveToken(user.ID, token); err != nil {
		return nil, "", err
	}
	return &user, token, nil
}

func (s *AuthService) FindOrCreateGoogleUser(ctx contractshttp.Context, email, name, avatarURL string) (*models.User, string, error) {
	cleanEmail := strings.ToLower(strings.TrimSpace(email))
	if !emailRegex.MatchString(cleanEmail) {
		return nil, "", fmt.Errorf("%w: format email Google tidak valid", ErrValidationFailed)
	}

	cleanName := strings.TrimSpace(name)
	if len(cleanName) < 2 {
		cleanName = strings.Split(cleanEmail, "@")[0]
	}
	if len([]rune(cleanName)) > 150 {
		cleanName = string([]rune(cleanName)[:150])
	}

	safeAvatar := ""
	trimmedAvatar := strings.TrimSpace(avatarURL)
	if strings.HasPrefix(trimmedAvatar, "https://") && len(trimmedAvatar) <= 255 {
		safeAvatar = trimmedAvatar
	}

	var user models.User
	err := facades.Orm().Query().Where("email = ?", cleanEmail).First(&user)
	if err != nil || user.ID == 0 {
		allowed, allowErr := s.IsEmailAllowedForRegistration(cleanEmail)
		if allowErr != nil {
			return nil, "", allowErr
		}
		if !allowed {
			return nil, "", ErrRegistrationRestricted
		}

		uid, uidErr := NewUUIDv4()
		if uidErr != nil {
			return nil, "", uidErr
		}
		var randBytes [32]byte
		if _, rErr := rand.Read(randBytes[:]); rErr != nil {
			return nil, "", rErr
		}
		hashed, hashErr := facades.Hash().Make(hex.EncodeToString(randBytes[:]))
		if hashErr != nil {
			return nil, "", hashErr
		}
		now := time.Now()
		user = models.User{
			UUID:         uid,
			Name:         cleanName,
			Email:        cleanEmail,
			PasswordHash: hashed,
			Role:         "user",
			AvatarURL:    safeAvatar,
			IsActive:     true,
			IsNameMasked: false,
			CreatedAt:    now,
			UpdatedAt:    now,
		}
		if err := facades.Orm().Query().Create(&user); err != nil {
			return nil, "", err
		}
	} else {
		if !user.IsActive {
			return nil, "", ErrAccountDisabled
		}
		if user.AvatarURL == "" && safeAvatar != "" {
			_, _ = facades.Orm().Query().
				Model(&models.User{}).
				Where("id = ?", user.ID).
				Update(map[string]any{
					"avatar_url": safeAvatar,
					"updated_at": time.Now(),
				})
			user.AvatarURL = safeAvatar
		}
	}

	token, err := facades.Auth(ctx).Login(&user)
	if err != nil {
		return nil, "", err
	}
	if err := s.UpdateActiveToken(user.ID, token); err != nil {
		return nil, "", err
	}
	return &user, token, nil
}

func HashToken(token string) string {
	sum := sha256.Sum256([]byte(strings.TrimSpace(token)))
	return hex.EncodeToString(sum[:])
}

func (s *AuthService) GetRegistrationMode() string {
	var setting models.AppSetting
	if err := facades.Orm().Query().Where("key = ?", "registration_mode").First(&setting); err == nil {
		if strings.TrimSpace(setting.Value) == "allowlist" {
			return "allowlist"
		}
	}
	return "open"
}

func (s *AuthService) IsEmailAllowedForRegistration(email string) (bool, error) {
	if s.GetRegistrationMode() != "allowlist" {
		return true, nil
	}
	cleanEmail := strings.ToLower(strings.TrimSpace(email))
	if cleanEmail == "" {
		return false, nil
	}
	return facades.Orm().Query().Model(&models.AllowedEmail{}).Where("email = ?", cleanEmail).Exists()
}

func (s *AuthService) UpdateActiveToken(userID uint, token string) error {
	hash := HashToken(token)
	_, err := facades.Orm().Query().
		Model(&models.User{}).
		Where("id = ?", userID).
		Update(map[string]any{
			"active_token_hash": hash,
			"updated_at":        time.Now(),
		})
	return err
}

func (s *AuthService) ClearActiveToken(userID uint) error {
	_, err := facades.Orm().Query().
		Model(&models.User{}).
		Where("id = ?", userID).
		Update(map[string]any{
			"active_token_hash": "",
			"updated_at":        time.Now(),
		})
	return err
}

func (s *AuthService) UpdateProfile(user *models.User, in UpdateProfileInput) (*models.User, error) {
	updates := map[string]any{
		"updated_at": time.Now(),
	}
	if in.Name != nil {
		name := strings.TrimSpace(*in.Name)
		if len(name) < 2 || len(name) > 150 {
			return nil, fmt.Errorf("%w: nama harus 2-150 karakter", ErrValidationFailed)
		}
		updates["name"] = name
		user.Name = name
	}
	if in.TargetInstansi != nil {
		instansi := strings.TrimSpace(*in.TargetInstansi)
		if len(instansi) > 150 {
			return nil, fmt.Errorf("%w: target instansi maksimal 150 karakter", ErrValidationFailed)
		}
		updates["target_instansi"] = instansi
		user.TargetInstansi = instansi
	}
	if in.PhoneWA != nil {
		cleaned := strings.NewReplacer(" ", "", "-", "").Replace(strings.TrimSpace(*in.PhoneWA))
		if !phoneWARegex.MatchString(cleaned) {
			return nil, fmt.Errorf("%w: nomor WhatsApp tidak valid (8-20 digit)", ErrValidationFailed)
		}
		updates["phone_wa"] = cleaned
		user.PhoneWA = cleaned
	}
	if err := applyRequiredText(in.DomicileProvince, "provinsi domisili", 100, "domicile_province", &user.DomicileProvince, updates); err != nil {
		return nil, err
	}
	if err := applyRequiredText(in.DomicileCity, "kota/kabupaten domisili", 100, "domicile_city", &user.DomicileCity, updates); err != nil {
		return nil, err
	}
	if in.EducationLevel != nil {
		lvl := strings.TrimSpace(*in.EducationLevel)
		if !validEducationLevels[lvl] {
			return nil, fmt.Errorf("%w: jenjang pendidikan tidak valid", ErrValidationFailed)
		}
		updates["education_level"] = lvl
		user.EducationLevel = lvl
	}
	if err := applyRequiredText(in.AlmaMater, "nama almamater", 150, "alma_mater", &user.AlmaMater, updates); err != nil {
		return nil, err
	}
	if err := applyRequiredText(in.StudyProgram, "jurusan/program studi", 150, "study_program", &user.StudyProgram, updates); err != nil {
		return nil, err
	}
	if in.GraduationYear != nil {
		maxYear := time.Now().Year() + 1
		if *in.GraduationYear < 1970 || *in.GraduationYear > maxYear {
			return nil, fmt.Errorf("%w: tahun lulus harus antara 1970-%d", ErrValidationFailed, maxYear)
		}
		updates["graduation_year"] = *in.GraduationYear
		user.GraduationYear = *in.GraduationYear
	}
	if err := applyRequiredText(in.TargetJabatan, "jabatan target", 150, "target_jabatan", &user.TargetJabatan, updates); err != nil {
		return nil, err
	}
	if in.CompleteOnboarding != nil && *in.CompleteOnboarding {
		if user.OnboardingStep() == "profile" ||
			strings.TrimSpace(user.TargetInstansi) == "" ||
			strings.TrimSpace(user.TargetJabatan) == "" {
			return nil, fmt.Errorf("%w: lengkapi data diri, almamater, dan formasi target terlebih dahulu", ErrValidationFailed)
		}
		now := time.Now()
		updates["onboarding_completed_at"] = now
		user.OnboardingCompletedAt = &now
	}
	if in.IsNameMasked != nil {
		updates["is_name_masked"] = *in.IsNameMasked
		user.IsNameMasked = *in.IsNameMasked
	}
	if in.NewPassword != "" {
		if len(in.NewPassword) < 6 {
			return nil, fmt.Errorf("%w: password baru minimal 6 karakter", ErrValidationFailed)
		}
		if !facades.Hash().Check(in.CurrentPassword, user.PasswordHash) {
			return nil, fmt.Errorf("%w: password saat ini salah", ErrValidationFailed)
		}
		hashed, err := facades.Hash().Make(in.NewPassword)
		if err != nil {
			return nil, err
		}
		updates["password_hash"] = hashed
		user.PasswordHash = hashed
	}

	if _, err := facades.Orm().Query().Model(user).Where("id = ?", user.ID).Update(updates); err != nil {
		return nil, err
	}
	return user, nil
}

func applyRequiredText(val *string, label string, maxLen int, col string, dst *string, updates map[string]any) error {
	if val == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*val)
	if len(trimmed) < 2 || len(trimmed) > maxLen {
		return fmt.Errorf("%w: %s harus 2-%d karakter", ErrValidationFailed, label, maxLen)
	}
	updates[col] = trimmed
	*dst = trimmed
	return nil
}

const avatarPublicDir = "./storage/app/public/avatars"

func removeLocalAvatar(avatarURL string) {
	if !strings.HasPrefix(avatarURL, "/storage/avatars/") {
		return
	}
	filename := filepath.Base(strings.TrimPrefix(avatarURL, "/storage/avatars/"))
	if filename == "" || filename == "." || filename == ".." {
		return
	}
	_ = os.Remove(filepath.Join(avatarPublicDir, filename))
}

func (s *AuthService) UpdateAvatar(user *models.User, fileBytes []byte, ext string) (*models.User, error) {
	if err := os.MkdirAll(avatarPublicDir, 0o755); err != nil {
		return nil, err
	}
	filename := fmt.Sprintf("%s-%d%s", user.UUID, time.Now().UnixNano(), ext)
	destPath := filepath.Join(avatarPublicDir, filename)
	if err := os.WriteFile(destPath, fileBytes, 0o644); err != nil {
		return nil, err
	}

	nextURL := "/storage/avatars/" + filename
	oldURL := user.AvatarURL
	now := time.Now()
	if _, err := facades.Orm().Query().Model(user).Where("id = ?", user.ID).Update(map[string]any{
		"avatar_url": nextURL,
		"updated_at": now,
	}); err != nil {
		_ = os.Remove(destPath)
		return nil, err
	}

	user.AvatarURL = nextURL
	user.UpdatedAt = now
	if oldURL != "" && oldURL != nextURL {
		removeLocalAvatar(oldURL)
	}
	return user, nil
}

func (s *AuthService) DeleteAvatar(user *models.User) (*models.User, error) {
	oldURL := user.AvatarURL
	now := time.Now()
	if _, err := facades.Orm().Query().Model(user).Where("id = ?", user.ID).Update(map[string]any{
		"avatar_url": "",
		"updated_at": now,
	}); err != nil {
		return nil, err
	}
	user.AvatarURL = ""
	user.UpdatedAt = now
	if oldURL != "" {
		removeLocalAvatar(oldURL)
	}
	return user, nil
}
