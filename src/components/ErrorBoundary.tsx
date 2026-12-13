import React from "react";
import { AlertCircle, Home, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface ErrorBoundaryProps {
  resetKey?: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "Terjadi kesalahan yang tidak terduga.",
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: "" });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto flex min-h-[60vh] max-w-md items-center justify-center p-4">
          <Card className="w-full">
            <CardHeader>
              <CardTitle>Halaman mengalami gangguan</CardTitle>
              <CardDescription>
                Tampilan gagal dimuat karena kesalahan teknis. Progres ujian yang sudah
                tersimpan tidak hilang.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Alert variant="destructive" role="status" aria-live="polite">
                <AlertCircle aria-hidden="true" />
                <AlertTitle>Detail gangguan</AlertTitle>
                <AlertDescription>{this.state.errorMessage}</AlertDescription>
              </Alert>
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2 border-t border-border pt-4">
              <Button
                type="button"
                size="sm"
                onClick={() => window.location.reload()}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Muat Ulang Halaman
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: "" });
                  window.location.hash = "#/dashboard";
                }}
              >
                <Home className="size-3.5" aria-hidden="true" />
                Ke Dashboard
              </Button>
            </CardFooter>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
