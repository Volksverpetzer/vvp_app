import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { confirmPlatformPayPayment } from "@stripe/stripe-react-native";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import StripeButton from "#/components/buttons/StripeButton.ios";
import API from "#/helpers/network/ServerAPI";
import { toast } from "#/helpers/toast";

// The promise returned by the last pay() call, so a test can await its outcome
let mockLastPress: Promise<unknown> | undefined;

jest.mock("@stripe/stripe-react-native", () => {
  const { Pressable } = require("react-native");
  const isPlatformPaySupported = jest.fn(() => Promise.resolve(true));
  return {
    PlatformPay: {
      PaymentType: { Immediate: "Immediate" },
      ButtonType: { Donate: 0 },
      ButtonStyle: { Black: 0 },
    },
    PlatformPayError: {
      Canceled: "Canceled",
      Failed: "Failed",
      Unknown: "Unknown",
    },
    PlatformPayButton: ({ onPress, disabled }: any) => (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          mockLastPress = onPress();
          // Mark it handled; a test that cares awaits it via mockLastPress
          mockLastPress.catch(() => {});
        }}
      />
    ),
    confirmPlatformPayPayment: jest.fn(),
    usePlatformPay: () => ({ isPlatformPaySupported }),
  };
});

jest.mock("#/helpers/network/ServerAPI", () => ({
  __esModule: true,
  default: { paymentIntent: jest.fn() },
}));

jest.mock("#/helpers/toast", () => ({
  toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() },
}));

jest.mock("#/constants/Config", () => ({
  __esModule: true,
  default: { isFoss: false },
}));

const paymentIntent = API.paymentIntent as jest.MockedFunction<
  typeof API.paymentIntent
>;
const confirm = confirmPlatformPayPayment as jest.MockedFunction<
  typeof confirmPlatformPayPayment
>;

const renderButton = async () => {
  const onSuccess = jest.fn();
  const screen = await render(
    <StripeButton amount={5} onSuccess={onSuccess} />,
  );
  const button = await screen.findByRole("button");
  return { ...screen, button, onSuccess };
};

describe("StripeButton (iOS)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows an error toast when the payment intent request fails", async () => {
    paymentIntent.mockRejectedValueOnce(new Error("Network Error"));
    const { button, onSuccess, getByRole } = await renderButton();

    await fireEvent.press(button);

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.error).toHaveBeenCalledWith(
      "Zahlung fehlgeschlagen",
      "Versuche es erneut.",
    );
    expect(confirm).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(getByRole("button").props.accessibilityState.disabled).toBe(false),
    );
  });

  it("shows an error toast when Apple Pay fails", async () => {
    paymentIntent.mockResolvedValueOnce({ client_secret: "secret" } as any);
    confirm.mockResolvedValueOnce({
      error: { code: "Failed", message: "declined" },
    } as any);
    const { button, onSuccess } = await renderButton();

    await fireEvent.press(button);

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.error).toHaveBeenCalledWith(
      "Zahlung fehlgeschlagen",
      "Versuche es erneut.",
    );
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("stays silent when the user cancels Apple Pay", async () => {
    paymentIntent.mockResolvedValueOnce({ client_secret: "secret" } as any);
    confirm.mockResolvedValueOnce({
      error: { code: "Canceled", message: "canceled" },
    } as any);
    const { button, onSuccess } = await renderButton();

    await fireEvent.press(button);

    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(toast.error).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("calls onSuccess without a toast when the payment succeeds", async () => {
    paymentIntent.mockResolvedValueOnce({ client_secret: "secret" } as any);
    confirm.mockResolvedValueOnce({ paymentIntent: {} } as any);
    const { button, onSuccess } = await renderButton();

    await fireEvent.press(button);

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("does not report an error in onSuccess as a failed payment", async () => {
    paymentIntent.mockResolvedValueOnce({ client_secret: "secret" } as any);
    confirm.mockResolvedValueOnce({ paymentIntent: {} } as any);
    const { button, onSuccess } = await renderButton();
    onSuccess.mockImplementation(() => {
      throw new Error("callback broke");
    });

    await fireEvent.press(button);

    await expect(mockLastPress).rejects.toThrow("callback broke");
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });
});
