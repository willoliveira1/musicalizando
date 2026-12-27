package update

import (
	"os"
	"os/exec"
	"testing"
	"time"
)

func startSleeper(t *testing.T, d string) *exec.Cmd {
	t.Helper()
	cmd := exec.Command(os.Args[0], "-test.run=^$")
	cmd.Env = append(os.Environ(), "UPDATE_TEST_SLEEP="+d)
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	return cmd
}

func TestParseWait(t *testing.T) {
	if pid, ok := ParseWait(WaitArgs(1234)); !ok || pid != 1234 {
		t.Errorf("ParseWait(WaitArgs(1234)) = %d, %v", pid, ok)
	}
	for _, args := range [][]string{nil, {WaitFlag}, {WaitFlag, "x"}, {WaitFlag, "0"}, {"--outro", "12"}, {WaitFlag, "12", "a"}} {
		if _, ok := ParseWait(args); ok {
			t.Errorf("ParseWait(%q) aceitou", args)
		}
	}
}

func TestWaitForExit(t *testing.T) {
	cmd := startSleeper(t, "700ms")
	inicio := time.Now()
	if !WaitForExit(cmd.Process.Pid, 10*time.Second) {
		t.Fatal("não percebeu que o processo terminou")
	}
	if time.Since(inicio) < 300*time.Millisecond {
		t.Error("voltou antes de o processo terminar")
	}
}

func TestWaitForExitTimeout(t *testing.T) {
	cmd := startSleeper(t, "10s")
	t.Cleanup(func() { _ = cmd.Process.Kill() })
	if WaitForExit(cmd.Process.Pid, 200*time.Millisecond) {
		t.Fatal("disse que terminou, mas o processo ainda roda")
	}
}

func TestWaitForExitGone(t *testing.T) {
	cmd := startSleeper(t, "0s")
	_ = cmd.Wait()
	if !WaitForExit(cmd.Process.Pid, time.Second) {
		t.Fatal("processo que já terminou deveria contar como terminado")
	}
}
