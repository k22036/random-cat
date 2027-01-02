import type { GetServerSideProps, NextPage } from "next";
import Image from "next/image";
import { useState } from "react";
import styles from "./index.module.css";

// getServerSidePropsから渡されるpropsの型
type Props = {
  initialImageUrl: string;
};

// ページコンポーネント関数にpropsを受け取る引数を追加する
const IndexPage: NextPage<Props> = ({ initialImageUrl }) => {
  const [clickedUrl, setClickedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const imageUrl = clickedUrl ?? initialImageUrl;

  const fetchNewImage = async () => {
    setLoading(true);
    setHasError(false);
    try {
      const newImage = await fetchImage();
      setClickedUrl(newImage.url);
    } catch {
      setHasError(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      <button
        type="button"
        onClick={fetchNewImage}
        disabled={loading}
        className={styles.button}
      >
        One more cat!
      </button>
      <div className={styles.frame}>
        {loading || (
          <Image
            src={imageUrl}
            priority
            alt="A random cat"
            fill
            sizes="400px"
            style={{ objectFit: "contain" }}
          />
        )}
      </div>
      {hasError && (
        <p role="alert">Unable to load a new cat. Please try again.</p>
      )}
    </div>
  );
};
export default IndexPage;

// サーバーサイドで実行する処理
export const getServerSideProps: GetServerSideProps<Props> = async () => {
  const image = await fetchImage(process.env.CAT_API_URL);
  return {
    props: {
      initialImageUrl: image.url,
    },
  };
};

type CatImage = {
  url: string;
};
const fetchImage = async (
  endpoint = "https://api.thecatapi.com/v1/images/search",
): Promise<CatImage> => {
  const res = await fetch(endpoint);
  if (!res.ok) {
    throw new Error(`The Cat API returned HTTP ${res.status}`);
  }

  const images: unknown = await res.json();
  const image: unknown = Array.isArray(images) ? images[0] : undefined;
  if (
    typeof image !== "object" ||
    image === null ||
    !("url" in image) ||
    typeof image.url !== "string" ||
    !URL.canParse(image.url)
  ) {
    throw new Error("The Cat API did not return an image URL");
  }

  return { url: image.url };
};
