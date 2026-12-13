FROM golang:1.26-alpine AS build
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o meridian .

FROM alpine:3.20
WORKDIR /app
COPY --from=build /app/meridian .
COPY --from=build /app/migrations ./migrations
COPY --from=build /app/seed ./seed
EXPOSE 8080
ENTRYPOINT ["./meridian"]
