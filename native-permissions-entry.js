import { Camera } from '@capacitor/camera';
import { PushNotifications } from '@capacitor/push-notifications';

// Explicit package imports register these plugins with Capacitor 7.
window.KCPermissionPlugins = { Camera, PushNotifications };
