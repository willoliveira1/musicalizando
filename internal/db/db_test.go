package db

import (
	"path/filepath"
	"testing"
)

func TestOpenMemoryCreatesSettingsTable(t *testing.T) {
	sqlDB, err := OpenMemory()
	if err != nil {
		t.Fatalf("OpenMemory: %v", err)
	}
	defer sqlDB.Close()

	var name string
	err = sqlDB.QueryRow(`SELECT name FROM sqlite_master WHERE type='table' AND name='settings'`).Scan(&name)
	if err != nil {
		t.Fatalf("settings table not found: %v", err)
	}
	if name != "settings" {
		t.Errorf("name = %q, want %q", name, "settings")
	}
}

func TestOpenCreatesFileAndEnablesForeignKeys(t *testing.T) {
	path := filepath.Join(t.TempDir(), "x.db")

	sqlDB, err := Open(path)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	defer sqlDB.Close()

	var fk int
	if err := sqlDB.QueryRow(`PRAGMA foreign_keys`).Scan(&fk); err != nil {
		t.Fatalf("PRAGMA foreign_keys: %v", err)
	}
	if fk != 1 {
		t.Errorf("foreign_keys = %d, want 1", fk)
	}
}
