package service

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"

	"github.com/oceanmnn/personal-finance-tracker/internal/config"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/repository"
)

type AuthService struct {
	repo *repository.Repository
	cfg  *config.Config
}

func NewAuthService(repo *repository.Repository, cfg *config.Config) *AuthService {
	return &AuthService{repo: repo, cfg: cfg}
}

func (s *AuthService) Register(ctx context.Context, req model.RegisterRequest) (*model.AuthResponse, error) {
	email := strings.ToLower(strings.TrimSpace(req.Email))

	existing, _ := s.repo.User.FindByEmail(ctx, email)
	if existing != nil {
		return nil, model.NewAppError(model.ErrConflict, "Бүртгэлтэй хэрэглэгч байна.")
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), s.cfg.BCryptCost)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Нууц үг хадгалахад алдаа гарлаа.", err)
	}

	user := &model.User{
		ID:           uuid.New().String(),
		Email:        email,
		PasswordHash: string(hash),
		CreatedAt:    time.Now().UTC(),
	}

	if err := s.repo.User.Create(ctx, user); err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Бүртгэх үед алдаа гарлаа.", err)
	}

	return s.generateTokens(ctx, user)
}

func (s *AuthService) Login(ctx context.Context, req model.LoginRequest) (*model.AuthResponse, error) {
	email := strings.ToLower(strings.TrimSpace(req.Email))

	user, err := s.repo.User.FindByEmail(ctx, email)
	if err != nil {
		return nil, model.NewAppError(model.ErrValidation, "Имэйл эсвэл нууц үг буруу байна.")
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		return nil, model.NewAppError(model.ErrValidation, "Имэйл эсвэл нууц үг буруу байна.")
	}

	return s.generateTokens(ctx, user)
}

func (s *AuthService) Refresh(ctx context.Context, refreshToken string) (*model.AuthResponse, error) {
	hash := hashToken(refreshToken)

	session, err := s.repo.Session.FindByRefreshHash(ctx, hash)
	if err != nil {
		return nil, model.NewAppError(model.ErrUnauthorized, "Хүчин төгөлдөр бус refresh токен.")
	}

	if err := s.repo.Session.Delete(ctx, session.ID); err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Алдаа гарлаа.", err)
	}

	user, err := s.repo.User.FindByID(ctx, session.UserID)
	if err != nil {
		return nil, model.NewAppError(model.ErrNotFound, "Хэрэглэгч олдсонгүй.")
	}

	return s.generateTokens(ctx, user)
}

func (s *AuthService) Logout(ctx context.Context, userID string) error {
	return s.repo.Session.DeleteByUserID(ctx, userID)
}

func (s *AuthService) Me(ctx context.Context, userID string) (*model.User, error) {
	user, err := s.repo.User.FindByID(ctx, userID)
	if err != nil {
		return nil, model.NewAppError(model.ErrNotFound, "Хэрэглэгч олдсонгүй.")
	}
	return user, nil
}

func (s *AuthService) DeleteProfile(ctx context.Context, userID string) error {
	return s.repo.User.Delete(ctx, userID)
}

func (s *AuthService) generateTokens(ctx context.Context, user *model.User) (*model.AuthResponse, error) {
	accessTTL := time.Duration(s.cfg.AccessTokenTTL) * time.Minute
	refreshTTL := time.Duration(s.cfg.RefreshTokenTTL) * time.Hour

	accessToken, err := s.generateAccessToken(user, accessTTL)
	if err != nil {
		return nil, err
	}

	refreshToken, refreshHash, err := s.generateRefreshToken()
	if err != nil {
		return nil, err
	}

	session := &model.Session{
		ID:               uuid.New().String(),
		UserID:           user.ID,
		RefreshTokenHash: refreshHash,
		ExpiresAt:        time.Now().UTC().Add(refreshTTL),
		CreatedAt:        time.Now().UTC(),
	}

	if err := s.repo.Session.Create(ctx, session); err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Сесс үүсгэхэд алдаа гарлаа.", err)
	}

	return &model.AuthResponse{
		AccessToken:  accessToken,
		RefreshToken: refreshToken,
		User:         user,
	}, nil
}

func (s *AuthService) generateAccessToken(user *model.User, ttl time.Duration) (string, error) {
	claims := jwt.MapClaims{
		"sub":   user.ID,
		"email": user.Email,
		"iat":   time.Now().Unix(),
		"exp":   time.Now().Add(ttl).Unix(),
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	tokenStr, err := token.SignedString([]byte(s.cfg.JWTSecret))
	if err != nil {
		return "", model.NewAppErrorWrapped(model.ErrInternal, "Токен үүсгэхэд алдаа гарлаа.", err)
	}
	return tokenStr, nil
}

func (s *AuthService) generateRefreshToken() (token string, hash string, err error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", "", model.NewAppErrorWrapped(model.ErrInternal, "Токен үүсгэхэд алдаа гарлаа.", err)
	}
	token = hex.EncodeToString(b)
	hash = hashToken(token)
	return token, hash, nil
}

func hashToken(token string) string {
	h := sha256.Sum256([]byte(token))
	return hex.EncodeToString(h[:])
}
