# Privacy answers for the store forms

Google Play's **Data safety** form and Apple's **App Privacy** labels, answered
from what the app does. The source of truth is the privacy policy at
https://polaris.evomedia.net/privacy.html, which evo.polaris's own tests keep
in step with its code. Kelly confirms these when filling in each form.

## What the app sends, in one table

| Request | When | What leaves the phone |
| --- | --- | --- |
| wheretheiss.at | When the sky view or Find the ISS needs the station | Nothing about the person: a list of times |
| Our server | Never, from the store apps | Nothing |

There is no account, no analytics library, no crash reporter and no
advertising SDK in the app. Settings stay in the app's own storage on the
phone.

## Google Play: Data safety

Google counts data as **collected** when the app sends it off the phone, even
to someone else's service and even for a moment. Since polaris 0.0.1.0.76 the
app sends nothing about the person anywhere: the elevation lookup is gone (a
link to an elevation website replaced it), and the ISS request carries only
times. So:

- **Does your app collect or share any of the required user data types?** No.
- The form then skips the data types; the result reads **No data collected**.
- Location is used on the phone only, to place the sky, and is never sent, so
  it is not "collected" in Google's sense.

## App Store: App Privacy

Apple counts data as **collected** only when it leaves the phone. Nothing
about the person leaves the phone: the ISS request carries only times. So:

- **Data Not Collected.**

## Permissions the apps ask for

| Permission | Why, in the words the app shows |
| --- | --- |
| Location (when in use) | To work out where the stars and the pole are from where you stand |
| Motion and orientation (iOS) | To turn the sky with your phone |

Both are optional: the location can be typed in, and Manual Mode steers the
sky with buttons.
