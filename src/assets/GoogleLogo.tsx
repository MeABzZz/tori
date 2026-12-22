import googleSignInMark from './google-sign-in-mark.png'

// Google Identity's approved light web button PNG, cropped to its mark.
// Source: https://developers.google.com/identity/branding-guidelines
export default function GoogleLogo() {
  return (
    <img
      src={googleSignInMark}
      alt=""
      width={20}
      height={20}
      className="size-5 shrink-0"
      draggable={false}
    />
  )
}
