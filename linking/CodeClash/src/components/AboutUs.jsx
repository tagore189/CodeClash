import { useCallback, useEffect } from "react";
import { Card } from "./ui/components";
import "../styles/public.css";

export default function AboutUs() {
  const handleSmoothScroll = useCallback((event) => {
    const href = event.target.getAttribute("href");
    if (href && href.startsWith("#")) {
      event.preventDefault();
      const targetId = href.slice(1);
      const targetElement = document.getElementById(targetId);
      if (targetElement) {
        targetElement.scrollIntoView({ behavior: "smooth" });
      }
    }
  }, []);

  useEffect(() => {
    const link = document.querySelector(".go-to-top-link");
    link?.addEventListener("click", handleSmoothScroll);
    return () => {
      link?.removeEventListener("click", handleSmoothScroll);
    };
  }, [handleSmoothScroll]);

  return (
    <main className="public-page" id="cc-main-content" tabIndex="-1">
      <article className="prose">
        <header className="page-header">
          <h1 id="about-top">About Us</h1>
          <p className="page-lead">
            CODECLASH is where coding meets creativity. We believe that writing code can be as expressive as painting a
            canvas or composing a song. Our platform brings together the art of storytelling and the logic of web
            development, challenging users to build interactive stories under time constraints, guided by imaginative
            prompts and evolving themes.
          </p>
        </header>

        <section>
          <h2 id="about-what-is">What is CodeClash?</h2>
          <p>
            CodeClash is an innovative, browser-based competition where developers take part in live coding events.
            Participants are given a theme, a time limit, and a creative constraint. They are then challenged to create
            beautiful, responsive web pages that reflect the prompt — all using only HTML, CSS, and JavaScript. As the
            race unfolds, participants not only showcase their skills but also learn from one another by voting and
            adapting previous winners' code in future rounds.
          </p>
        </section>

        <section>
          <h2 id="about-what-does-it-do">What does it do?</h2>
          <p>
            It transforms the way people learn and build with code. With a built-in live code editor, real-time previews,
            and a growing library of past challenges, CODECLASH encourages rapid learning through doing. Profiles, points,
            and leaderboards gamify the experience, while feedback tools and comments foster a sense of constructive
            community. It also empowers schools, clubs, and organizations to host their own private or themed challenges.
          </p>
        </section>

        <section>
          <h2 id="about-why-we-built-it">Why we built it</h2>
          <p>
            We built CODECLASH to inspire a new generation of developers — one that values creativity as much as logic.
            We wanted to make learning front-end development exciting and expressive, while also helping users build a
            strong portfolio of real projects. By turning code into a social, gamified journey, we help coders discover
            their voice and push the boundaries of what is possible on the web.
          </p>
        </section>

        <Card title="Additional values and features">
          <p>
            The platform promotes hands-on learning. Every submission you create can be part of your public portfolio,
            showing off your style and skill. Whether you are just starting out or looking for your next spark of
            inspiration, CODECLASH is a launchpad for talent and self-expression.
          </p>
        </Card>

        <p className="go-to-top-wrapper">
          <a href="#about-top" className="go-to-top-link">
            <button className="go-to-top-button" aria-label="Go to top">
              ↑
            </button>
          </a>
        </p>
      </article>
    </main>
  );
}
