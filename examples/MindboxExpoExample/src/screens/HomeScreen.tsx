import React, { useEffect, useCallback, useState } from 'react';
import { SafeAreaView, StyleSheet, Text, View, Button, Platform } from 'react-native';
import MindboxSdk, { LogLevel } from 'mindbox-sdk';
import { sendAsync, sendSync } from '../utils/MindboxOperations';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { isMindboxPush } from 'mindbox-expo-plugin';
import { getAppIconName, setAlternateAppIcon, type AlternateAppIcons } from 'expo-alternate-app-icons';

const ALTERNATE_ICONS: AlternateAppIcons[] = ['Dark', 'Green'];

// used with expo-notifications
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

function handleRegistrationError(errorMessage: string): never {
  alert(errorMessage);
  throw new Error(errorMessage);
}

// used with expo-notifications
async function registerForPushNotificationsAsync(): Promise<string | undefined> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF231F7C',
    });
  }

  // request permission
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus === 'granted') {
    MindboxSdk.updateNotificationPermissionStatus(true)
  }

  // used with expo-notifications
  const projectId =
    (Constants as any)?.expoConfig?.extra?.eas?.projectId ?? (Constants as any)?.easConfig?.projectId;
  if (!projectId) {
    handleRegistrationError('Project ID not found');
  }
  try {
    const pushTokenString = (
      await Notifications.getExpoPushTokenAsync({
        projectId,
      })
    ).data;
    const token = await Notifications.getDevicePushTokenAsync();
    console.log('Native token:', token);
    console.log('Expo Token is ' + pushTokenString);

    return pushTokenString;
  } catch (e: unknown) {
    handleRegistrationError(`${e}`);
  }
}
const configuration = {
  domain: 'api.mindbox.ru',
  endpointId: Platform.OS === 'ios' ? 'Mpush-test.IosExpo' : 'Mpush-test.AndroidExpo',
  subscribeCustomerIfCreated: true,
  shouldCreateCustomer: true,
};

export default function HomeScreen(): React.JSX.Element {
  const [deviceUUID, setDeviceUUID] = useState('Empty');
  const [token, setToken] = useState('Empty');
  const [sdkVersion, setSdkVersion] = useState('Empty');
  const [expoPushToken, setExpoPushToken] = useState('');
  const [notification, setNotification] = useState<Notifications.Notification | undefined>(undefined);
  const [pushData, setPushData] = useState<{ pushUrl: string | null; pushPayload: string | null }>({
    pushUrl: null,
    pushPayload: null,
  })
  const [appIcon, setAppIcon] = useState<string | null>(() => getAppIconName());

  const changeAppIcon = useCallback(async (icon: AlternateAppIcons | null) => {
    try {
      await setAlternateAppIcon(icon);
    } catch (error) {
      console.log(error);
    }
    setAppIcon(getAppIconName());
  }, []);

  const appInitializationCallback = useCallback(async () => {
    try {
      await MindboxSdk.initialize(configuration);
    } catch (error) {
      console.log(error);
    }
  }, []);

  useEffect(() => {
    appInitializationCallback();
    MindboxSdk.setLogLevel(LogLevel.DEBUG);
    MindboxSdk.getDeviceUUID(setDeviceUUID);
    MindboxSdk.getTokens(setToken);
    MindboxSdk.getSdkVersion((version: string) => {
      setSdkVersion(version);
    });


    // Expo-notification: Check whether a notification was opened at app launch (when the app was killed)
   try {
     const response = Notifications.getLastNotificationResponse();
     if (response) {
       if (isMindboxPush(response)) {
         console.log("MindboxPush opened the app from killed state (when app was killed)");
       } else {
         console.log("App opened from expo notification (when app was killed):");
       }
     }
   } catch (error) {
     console.log("Error getting last notification response:", error);
   }

  }, [appInitializationCallback]);

  // used with expo-notifications
  useEffect(() => {
    registerForPushNotificationsAsync()
      .then(tokenValue => setExpoPushToken(tokenValue ?? ''))
      .catch((error: unknown) => setExpoPushToken(`${error}`));

    const notificationListener = Notifications.addNotificationReceivedListener(value => {
      console.log('addNotificationReceivedListener');
        if (isMindboxPush(value)) {
          console.log("Received Mindbox push notification");
          return
        }
      setNotification(value);
    });

    const responseListener = Notifications.addNotificationResponseReceivedListener(response => {
      const identifier = response.notification.request.identifier;
      if (isMindboxPush(response)) {
         console.log("Mindbox push notification clicked (app in background or foreground)");
      }
       else
       {
          console.log("Expo push notification clicked (app in background or foreground)");
       }
   console.log(response)
    });

    return () => {
      notificationListener.remove();
      responseListener.remove();
    };
  }, []);

  const getPushData = useCallback(
    (pushUrl: string | null, pushPayload: string | null) => {
      console.log("MindboxSdk.onPushClickReceived called!", { pushUrl, pushPayload });
      setTimeout(() => {
        // https://developers.mindbox.ru/docs/flutter-push-navigation-react-native
        setPushData({ pushUrl, pushPayload })
      }, 600)
    },
    []
  )

  useEffect(() => {
    // https://developers.mindbox.ru/docs/%D0%BC%D0%B5%D1%82%D0%BE%D0%B4%D1%8B-react-natice-sdk#onpushclickreceived
    MindboxSdk.onPushClickReceived(getPushData)
  }, [getPushData])

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.textContainer}>
        <Text style={styles.text}>{`Mindbox expo example`}</Text>
        <Text style={styles.text}>{`Device UUID: ${deviceUUID}`}</Text>
        <Text style={styles.text}>{`Token: ${token}`}</Text>
        <Text style={styles.text}>{`SdkVersion: ${sdkVersion}`}</Text>
        <Text style={styles.text}>{`Push URL: ${pushData.pushUrl ?? 'Empty'}`}</Text>
        <Text style={styles.text} selectable numberOfLines={10}>{`Push Payload: ${pushData.pushPayload ?? 'Empty'}`}</Text>
        <Text style={styles.text}>{`Expo push token: ${expoPushToken}`}</Text>
        <Text style={styles.text}>{`Expo notification title: ${notification?.request.content.title ?? ''}`}</Text>
        <Text style={styles.text}>{`Expo notification body: ${notification?.request.content.body ?? ''}`}</Text>
        <Text style={styles.text} selectable numberOfLines={10}>{`Notification data: ${notification ? JSON.stringify(notification.request.content.data) : ''}`}</Text>
      </View>
      <View style={styles.buttonsContainer}>
        <Button title="Send Async" onPress={sendAsync} />
        <View style={styles.buttonSpacing} />
        <Button title="Send Sync" onPress={sendSync} />
      </View>
      <View style={styles.buttonsContainer}>
        <Text style={styles.text}>{`App icon: ${appIcon ?? 'Default'}`}</Text>
        <View style={styles.iconButtons}>
          <Button title="Default" onPress={() => changeAppIcon(null)} />
          {ALTERNATE_ICONS.map(icon => (
            <Button key={icon} title={icon} onPress={() => changeAppIcon(icon)} />
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  textContainer: {
    alignItems: 'flex-start'
  },
  buttonsContainer: {
    marginTop: 20,
    width: '80%'
  },
  buttonSpacing: {
    height: 10
  },
  iconButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  text: {
    fontSize: 16,
    marginVertical: 5
  }
});
