import { getEspnCookies } from "./src/app/_helpers/auth-helper"

async function main() {
  try {
    const cookies = await getEspnCookies()
    console.log("Cookies retrieved successfully:", cookies)
  } catch (error) {
    console.error("Error retrieving cookies:", error)
  }
}

main()
