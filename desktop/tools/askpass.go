// OpenSSH starts this short-lived helper for its password prompt.
package main

import (
    "fmt"
    "os"
    "strings"
)

func main() {
    if len(os.Args) != 2 || !strings.Contains(strings.ToLower(os.Args[1]), "password") || os.Getenv("SSH_ASKPASS_PROMPT") == "confirm" {
        os.Exit(1)
    }
    password := os.Getenv("WACI_SFTP_PASSWORD")
    if password == "" || strings.ContainsAny(password, "\r\n") {
        os.Exit(1)
    }
    fmt.Println(password)
}
