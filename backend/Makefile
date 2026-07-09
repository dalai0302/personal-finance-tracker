.PHONY: all build run test lint clean dev migrate-up migrate-down

APP_NAME = tugrug-backend
BUILD_DIR = ./build

all: build

build:
	go build -o $(BUILD_DIR)/$(APP_NAME) ./cmd/server

run:
	go run ./cmd/server

dev:
	ENV=development go run ./cmd/server

test:
	go test ./... -v -count=1

test-cover:
	go test ./... -coverprofile=coverage.out
	go tool cover -html=coverage.out -o coverage.html

lint:
	go vet ./...
	staticcheck ./...

clean:
	rm -rf $(BUILD_DIR) coverage.out coverage.html

migrate-up:
	migrate -path migrations -database "$(DATABASE_URL)" up

migrate-down:
	migrate -path migrations -database "$(DATABASE_URL)" down

migrate-create:
	migrate create -ext sql -dir migrations -seq $(name)

docker-build:
	docker build -t $(APP_NAME) .

docker-run:
	docker-compose up -d

docker-stop:
	docker-compose down

.PHONY: deps
deps:
	go mod tidy
	go mod verify
