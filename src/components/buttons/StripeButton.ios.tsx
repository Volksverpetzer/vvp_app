import {
  PlatformPay,
  PlatformPayButton,
  PlatformPayError,
  confirmPlatformPayPayment,
  usePlatformPay,
} from "@stripe/stripe-react-native";
import Constants from "expo-constants";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import type { StripeButtonProperties } from "#/components/buttons/StripeButton";
import UiSpinner from "#/components/ui/UiSpinner";
import { radii } from "#/constants/BorderRadius";
import Config from "#/constants/Config";
import API from "#/helpers/network/ServerAPI";
import { toast } from "#/helpers/toast";

const showPaymentError = () => {
  toast.error("Zahlung fehlgeschlagen", "Versuche es erneut.");
};

const styles = StyleSheet.create({
  loadingContainer: {
    height: 40,
    width: 220,
    justifyContent: "center",
    alignItems: "center",
  },
});

const StripeButton = (props: StripeButtonProperties) => {
  const { amount, onStart, onSuccess, onSupportChecked } = props;
  const [isLoading, setIsLoading] = useState(true);
  const [isSupported, setIsSupported] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const { isPlatformPaySupported } = usePlatformPay();
  const onSupportCheckedRef = useRef(onSupportChecked);

  // Keep ref up to date
  useEffect(() => {
    onSupportCheckedRef.current = onSupportChecked;
  }, [onSupportChecked]);

  useEffect(() => {
    let mounted = true;

    const checkSupport = async () => {
      let supported = false;
      try {
        supported = await isPlatformPaySupported();
      } finally {
        if (mounted) {
          setIsSupported(supported);
          setIsLoading(false);
          onSupportCheckedRef.current?.(supported);
        }
      }
    };

    void checkSupport();

    return () => {
      mounted = false;
    };
  }, [isPlatformPaySupported]);

  if (Config.isFoss) return null;

  /**
   * Fetch the client secret from "payment/paymentIntent" endpoint
   */
  const fetchPaymentIntentClientSecret = async () => {
    const data = await API.paymentIntent(amount);
    return data.client_secret;
  };

  /**
   * Handle the payment process
   */
  const pay = async () => {
    // Prevent multiple concurrent payment flows
    if (isProcessing) {
      return;
    }

    setIsProcessing(true);
    onStart?.();
    let paid = false;
    try {
      const clientSecret = await fetchPaymentIntentClientSecret();
      const applePay: PlatformPay.ApplePayBaseParams = {
        cartItems: [
          {
            label: "Kaffeekasse " + Constants.expoConfig.name,
            amount: amount.toString(),
            paymentType: PlatformPay.PaymentType.Immediate,
          },
        ],
        merchantCountryCode: "DE",
        currencyCode: "EUR",
      };
      const result = await confirmPlatformPayPayment(clientSecret, {
        applePay,
      });
      if (result.error) {
        // Closing the Apple Pay sheet is not an error worth reporting
        if (result.error.code !== PlatformPayError.Canceled) {
          console.error(result.error);
          showPaymentError();
        }
        return;
      }
      paid = true;
    } catch (error) {
      // e.g. offline or a server error while creating the payment intent
      console.error(error);
      showPaymentError();
    } finally {
      setIsProcessing(false);
    }
    // Outside the try: an error in the callback must not be reported as a
    // failed payment, or the user might pay again after a successful charge
    if (paid) {
      onSuccess();
    }
  };

  // Show loading indicator while checking support
  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <UiSpinner size="small" />
      </View>
    );
  }

  // Don't render if Platform Pay is not supported
  if (!isSupported) {
    return null;
  }

  return (
    <PlatformPayButton
      onPress={pay}
      type={PlatformPay?.ButtonType?.Donate}
      appearance={PlatformPay?.ButtonStyle?.Black}
      borderRadius={radii.xs}
      style={{ width: 220, height: 40 }}
      disabled={isProcessing}
    />
  );
};

export default StripeButton;
