package settings

import (
	"context"
	"testing"

	"agrega-musicas/internal/db"
)

func TestStoreGetSet(t *testing.T) {
	sqlDB, err := db.OpenMemory()
	if err != nil {
		t.Fatalf("OpenMemory: %v", err)
	}
	defer sqlDB.Close()

	store := NewStore(sqlDB)
	ctx := context.Background()

	if _, ok, err := store.Get(ctx, "missing"); err != nil || ok {
		t.Fatalf("Get missing: ok=%v err=%v", ok, err)
	}

	if err := store.Set(ctx, "key", "value1"); err != nil {
		t.Fatalf("Set: %v", err)
	}
	value, ok, err := store.Get(ctx, "key")
	if err != nil || !ok || value != "value1" {
		t.Fatalf("Get after Set: value=%q ok=%v err=%v", value, ok, err)
	}

	if err := store.Set(ctx, "key", "value2"); err != nil {
		t.Fatalf("Set update: %v", err)
	}
	value, ok, err = store.Get(ctx, "key")
	if err != nil || !ok || value != "value2" {
		t.Fatalf("Get after update: value=%q ok=%v err=%v", value, ok, err)
	}
}
