import { notifications } from "@mantine/notifications";
import { ApiError } from "../api/client";

export function notifySuccess(message: string) {
  notifications.show({ color: "green", message });
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  return "Ocorreu um erro inesperado";
}

export function notifyError(error: unknown) {
  notifications.show({ color: "red", message: errorMessage(error) });
}

export function notifyErrorMessage(message: string) {
  notifications.show({ color: "red", message });
}
