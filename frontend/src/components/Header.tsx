import { Music } from "lucide-react";

const Header = () => {
  return (
    <header className="border-b bg-card px-6 py-4">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Music className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">AI Mixing Assistant</h1>
          <p className="text-sm text-muted-foreground">Professional audio mixing powered by AI</p>
        </div>
      </div>
    </header>
  );
};

export default Header;