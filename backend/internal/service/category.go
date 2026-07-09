package service

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/repository"
)

type CategoryService struct {
	repo *repository.Repository
}

func (s *CategoryService) List(ctx context.Context, userID string) ([]model.Category, error) {
	cats, err := s.repo.Category.List(ctx, userID)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Ангилал авахад алдаа гарлаа.", err)
	}
	return cats, nil
}

func (s *CategoryService) Create(ctx context.Context, userID string, req model.CreateCategoryRequest) (*model.Category, error) {
	exists, err := s.repo.Category.Exists(ctx, req.Name, req.Type, userID)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Алдаа гарлаа.", err)
	}
	if exists {
		return nil, model.NewAppError(model.ErrConflict, "Ийм нэртэй ангилал аль хэдийн бүртгэгдсэн байна.")
	}

	cat := &model.Category{
		ID:       uuid.New().String(),
		Name:     req.Name,
		Type:     req.Type,
		IsCustom: true,
		UserID:   &userID,
		CreateAt: time.Now().UTC(),
	}

	if err := s.repo.Category.Create(ctx, cat); err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Ангилал үүсгэхэд алдаа гарлаа.", err)
	}
	return cat, nil
}

func (s *CategoryService) Update(ctx context.Context, id, userID, name string) error {
	cats, err := s.repo.Category.List(ctx, userID)
	if err != nil {
		return model.NewAppErrorWrapped(model.ErrInternal, "Алдаа гарлаа.", err)
	}

	var cat *model.Category
	for _, c := range cats {
		if c.ID == id {
			cat = &c
			break
		}
	}
	if cat == nil {
		return model.NewAppError(model.ErrNotFound, "Ангилал олдсонгүй.")
	}
	if cat.UserID == nil || *cat.UserID != userID {
		return model.NewAppError(model.ErrForbidden, "Зөвхөн өөрийн үүсгэсэн ангиллыг засах боломжтой.")
	}

	if err := s.repo.Category.UpdateName(ctx, id, name); err != nil {
		return model.NewAppErrorWrapped(model.ErrInternal, "Ангилал засахад алдаа гарлаа.", err)
	}
	return nil
}

func (s *CategoryService) Delete(ctx context.Context, id, userID string) error {
	cats, err := s.repo.Category.List(ctx, userID)
	if err != nil {
		return model.NewAppErrorWrapped(model.ErrInternal, "Алдаа гарлаа.", err)
	}

	var cat *model.Category
	for _, c := range cats {
		if c.ID == id {
			cat = &c
			break
		}
	}
	if cat == nil {
		return model.NewAppError(model.ErrNotFound, "Ангилал олдсонгүй.")
	}

	inUse, err := s.repo.Category.InUseByUser(ctx, cat.Name, userID)
	if err != nil {
		return model.NewAppErrorWrapped(model.ErrInternal, "Алдаа гарлаа.", err)
	}
	if inUse {
		return model.NewAppError(model.ErrConflict, "Уг ангиллыг гүйлгээнд ашигласан байгаа тул устгах боломжгүй.")
	}

	if err := s.repo.Category.Delete(ctx, id); err != nil {
		return model.NewAppErrorWrapped(model.ErrInternal, "Ангилал устгахад алдаа гарлаа.", err)
	}

	_ = s.repo.Budget.DeleteByCategory(ctx, userID, cat.Name)
	return nil
}
