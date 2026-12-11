Feature: Copy install instructions for a native release
  A reader can install the selected platform with NeoC, or copy the manual
  steps instead. Historical platforms stay available without a managed command.

  Scenario: A supported release target has two independent install commands
    Given a native release offers Linux x86-64, Apple Silicon and historical Intel Mac archives
    When I select "macOS arm64"
    Then the managed clipboard command targets Apple Silicon and names the CLI prerequisite
    And the manual clipboard command downloads only the Apple Silicon archive

  Scenario: An Intel Mac can still download a historical archive
    Given a native release offers Linux x86-64, Apple Silicon and historical Intel Mac archives
    When I select "macOS x86-64"
    Then only the manual Intel archive is offered
