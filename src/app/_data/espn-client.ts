import axios from "axios";
import * as dotenv from "dotenv";

dotenv.config();

const ESPN_S2 = process.env.ESPN_S2;
const SWID = process.env.SWID;
const LEAGUE_ID = process.env.LEAGUE_ID;

/**
 * Prototype client to test ESPN API authentication.
 *
 * NOTE: This is a prototype and not for production use.
 */
export async function testEspnConnection() {
  if (!ESPN_S2 || !SWID || !LEAGUE_ID) {
    throw new Error(
      "Missing environment variables: ESPN_S2, SWID, or LEAGUE_ID",
    );
  }

  const cookie = `espn_s2=${ESPN_S2}; SWID={${SWID}};`;

  // Endpoint to fetch draft details
  const url = `https://fantasy.espn.com/apis/v3/games/ffl/leagueHistory/${LEAGUE_ID}?view=mDraftDetail`;

  try {
    const response = await axios.get(url, {
      headers: { Cookie: cookie },
    });

    console.log("Successfully connected to ESPN API!");
    console.log(
      "League Name (example data):",
      response.data[0]?.settings?.name,
    );
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      console.error("Failed to connect to ESPN API:", error.message);
      if (error.response) {
        console.error("Status Code:", error.response.status);
      }
    } else {
      console.error("An unexpected error occurred:", error);
    }
  }
}

// Execute directly
testEspnConnection();
