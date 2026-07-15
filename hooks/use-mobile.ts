import * as React from "react"

const MOBILE_BREAKPOINT = 768

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined)

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    }
    mql.addEventListener("change", onChange)
    // setIsMobile is initialized on the first render via useState when possible, or we can just let the effect handle the event.
    // However, the rule warns about sync setState in effect. We can wrap it in requestAnimationFrame or just set the initial state correctly.
    // Let's remove the sync call and set the state correctly initially if possible, or just wrap in RAF.
    
    let isMounted = true;
    requestAnimationFrame(() => {
      if (isMounted) {
        setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
      }
    });

    return () => {
      isMounted = false;
      mql.removeEventListener("change", onChange)
    }
  }, [])

  return !!isMobile
}
